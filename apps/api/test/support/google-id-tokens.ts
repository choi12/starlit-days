// e2e 테스트에서 구글 대신 RS256 ID 토큰을 서명하고, 그 공개 키로 검증하는 검증기를 만든다
import { ConfigService } from '@nestjs/config';
import type { Certificates } from 'google-auth-library';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import type { Env } from '../../src/config/env.js';
import { GoogleIdTokenVerifier } from '../../src/users/google-id-token.verifier.js';

// vitest.config.e2e.ts의 GOOGLE_WEB_CLIENT_ID
export const WEB_CLIENT_ID = '100-webclient.apps.googleusercontent.com';

export type Claims = Record<string, unknown>;

export class GoogleTokenSigner {
  readonly kid = randomBytes(8).toString('hex');
  private readonly keys = generateKeyPairSync('rsa', { modulusLength: 2048 });

  // 구글 공개 키 응답(PEM 형식)과 같은 모양
  get certificates(): Certificates {
    return {
      [this.kid]: this.keys.publicKey
        .export({ type: 'spki', format: 'pem' })
        .toString(),
    };
  }

  // 실제 구글 토큰처럼 1시간짜리. overrides로 칸을 바꾸거나 undefined로 뺀다
  idToken(sub: string, overrides: Claims = {}): string {
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      iss: 'https://accounts.google.com',
      aud: WEB_CLIENT_ID,
      azp: '200-android.apps.googleusercontent.com',
      sub,
      iat: now,
      exp: now + 3600,
      ...overrides,
    };
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const signed = `${encode({ alg: 'RS256', kid: this.kid, typ: 'JWT' })}.${encode(claims)}`;
    const signature = sign('sha256', Buffer.from(signed), this.keys.privateKey);
    return `${signed}.${signature.toString('base64url')}`;
  }
}

// 구글 공개 키를 받는 부분만 바꾸고 나머지 검증은 실제 코드 그대로다
export function verifierFor(
  signer: GoogleTokenSigner,
): (config: ConfigService<Env, true>) => GoogleIdTokenVerifier {
  return (config) =>
    new (class extends GoogleIdTokenVerifier {
      protected override async certificates(): Promise<Certificates> {
        return signer.certificates;
      }
    })(config);
}
