// e2e 테스트에서 브라우저와 인증기 대신 진짜 서명이 든 WebAuthn 응답을 만드는 소프트웨어 인증기(ES256, 증명 none)
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from 'node:crypto';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';

// CBOR(RFC 8949) 중 등록 응답에 쓰는 것만: 정수, 바이트열, 글자열, 맵
function cbor(value: unknown): Buffer {
  const head = (major: number, length: number) =>
    length < 24
      ? Buffer.from([(major << 5) | length])
      : length < 256
        ? Buffer.from([(major << 5) | 24, length])
        : Buffer.from([(major << 5) | 25, length >> 8, length & 0xff]);
  if (typeof value === 'number') {
    return value >= 0 ? head(0, value) : head(1, -1 - value);
  }
  if (typeof value === 'string') {
    const bytes = Buffer.from(value);
    return Buffer.concat([head(3, bytes.length), bytes]);
  }
  if (value instanceof Uint8Array) {
    return Buffer.concat([head(2, value.length), value]);
  }
  if (value instanceof Map) {
    const entries = [...value].flatMap(([k, v]) => [cbor(k), cbor(v)]);
    return Buffer.concat([head(5, value.size), ...entries]);
  }
  throw new Error(`CBOR로 바꿀 수 없는 값: ${String(value)}`);
}

const sha256 = (data: string | Buffer) =>
  createHash('sha256').update(data).digest();

// 인증기 데이터의 플래그(WebAuthn §6.1): 사용자 존재(UP), 사용자 확인(UV), 자격 증명 포함(AT)
const UP = 0x01;
const UV = 0x04;
const AT = 0x40;

export class VirtualAuthenticator {
  readonly credentialId = randomBytes(16);
  readonly id = this.credentialId.toString('base64url');
  private readonly keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  // 서명할 때마다 하나씩 는다. 동기화되는 패스키처럼 0으로 두려면 바꾼다
  counter = 0;
  // false면 생체 인식·PIN 확인 없이 터치만 한 응답을 만든다
  userVerified = true;

  constructor(
    private readonly rpID: string,
    private readonly origin: string,
  ) {}

  register(options: { challenge: string }): RegistrationResponseJSON {
    const jwk = this.keys.publicKey.export({ format: 'jwk' });
    // COSE_Key: kty EC2(2), alg ES256(-7), crv P-256(1), x, y
    const coseKey = cbor(
      new Map<number, number | Buffer>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')],
        [-3, Buffer.from(jwk.y!, 'base64url')],
      ]),
    );
    const idLength = Buffer.alloc(2);
    idLength.writeUInt16BE(this.credentialId.length);
    const authData = Buffer.concat([
      this.authDataHead(AT),
      Buffer.alloc(16), // AAGUID(증명 none이라 0)
      idLength,
      this.credentialId,
      coseKey,
    ]);
    const attestationObject = cbor(
      new Map<string, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authData],
      ]),
    );
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      response: {
        clientDataJSON: this.clientData('webauthn.create', options.challenge),
        attestationObject: attestationObject.toString('base64url'),
        transports: ['internal'],
      },
      clientExtensionResults: {},
    };
  }

  authenticate(
    options: { challenge: string },
    origin = this.origin,
  ): AuthenticationResponseJSON {
    this.counter += 1;
    const authData = this.authDataHead(0);
    const clientDataJSON = this.clientData(
      'webauthn.get',
      options.challenge,
      origin,
    );
    const signature = sign(
      'sha256',
      Buffer.concat([
        authData,
        sha256(Buffer.from(clientDataJSON, 'base64url')),
      ]),
      this.keys.privateKey,
    );
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      response: {
        clientDataJSON,
        authenticatorData: authData.toString('base64url'),
        signature: signature.toString('base64url'),
      },
      clientExtensionResults: {},
    };
  }

  // RP ID 해시(32) + 플래그(1) + 서명 횟수(4)
  private authDataHead(extraFlags: number): Buffer {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    const flags = UP | (this.userVerified ? UV : 0) | extraFlags;
    return Buffer.concat([sha256(this.rpID), Buffer.from([flags]), counter]);
  }

  private clientData(
    type: string,
    challenge: string,
    origin = this.origin,
  ): string {
    return Buffer.from(
      JSON.stringify({ type, challenge, origin, crossOrigin: false }),
    ).toString('base64url');
  }
}
