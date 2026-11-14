// 앱이 보낸 구글 ID 토큰을 검증하고 구글 계정 번호(sub)를 돌려준다
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Certificates, OAuth2Client } from 'google-auth-library';
import type { Env } from '../config/env.js';

// 구글 ID 토큰의 발급자는 이 둘뿐이다(구글 OpenID Connect 문서)
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

// 구글은 sub를 255자 이하의 ASCII라고 한다. 표의 칸(user_identities.subject)과 맞춘다
const SUBJECT = /^[\x21-\x7e]{1,255}$/;

// 라이브러리의 오류 문구는 토큰이나 그 내용(이메일·이름)을 붙여 와서, 로그에는 정해 둔 이유만 남긴다
const REASONS: [RegExp, string][] = [
  [/^Wrong recipient/, 'aud'],
  [/^Invalid issuer/, 'iss'],
  [/^Token used too late/, 'expired'],
  [/^Token used too early/, 'not-yet-valid'],
  [/^Expiration time too far in future/, 'exp-too-far'],
  [/^(Invalid token signature|No pem found)/, 'signature'],
];

export function rejectionReason(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return REASONS.find(([pattern]) => pattern.test(message))?.[1] ?? 'malformed';
}

@Injectable()
export class GoogleIdTokenVerifier {
  private readonly logger = new Logger(GoogleIdTokenVerifier.name);
  private readonly client = new OAuth2Client();
  private readonly audience: string;

  constructor(config: ConfigService<Env, true>) {
    this.audience = config.get('GOOGLE_WEB_CLIENT_ID', { infer: true });
  }

  // 구글 백엔드 검증 안내가 꼭 보라는 서명·aud·iss·exp를 확인한다(exp는 시계 오차 5분까지 봐준다).
  // 라이브러리의 verifyIdToken()과 같은 검사에서 발급자만 구글 문서의 둘로 좁혔다(라이브러리 기본값에는 googleapis.com도 있다).
  // 공개 키를 받지 못한 것은 토큰 탓이 아니라서 던진다(500)
  async verify(idToken: string): Promise<string | null> {
    const certificates = await this.certificates();
    try {
      const ticket = await this.client.verifySignedJwtWithCertsAsync(
        idToken,
        certificates,
        this.audience,
        ISSUERS,
      );
      const subject = ticket.getPayload()?.sub;
      if (subject !== undefined && SUBJECT.test(subject)) return subject;
      this.logger.warn('구글 ID 토큰 거절: sub');
    } catch (error) {
      this.logger.warn(`구글 ID 토큰 거절: ${rejectionReason(error)}`);
    }
    return null;
  }

  // 구글 공개 키. 라이브러리가 응답의 Cache-Control 동안 기억한다. e2e 테스트는 이것만 바꿔 끼운다
  protected async certificates(): Promise<Certificates> {
    return (await this.client.getFederatedSignonCertsAsync()).certs;
  }
}
