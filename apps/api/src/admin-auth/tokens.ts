// 쿠키·링크에 주는 무작위 토큰을 만들고, DB에 둘 해시를 계산한다
import { createHash, randomBytes } from 'node:crypto';

// 32바이트(256비트). OWASP는 세션 ID에 64비트 이상의 엔트로피를 요구한다
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

// DB에는 토큰 대신 SHA-256만 둔다. 토큰이 무작위라 소금(salt) 없이도 해시로 토큰을 되찾을 수 없다
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
