// 구글 ID 토큰을 거절한 이유를 로그에 남길 때 토큰 내용이 섞이지 않는지 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { rejectionReason } from './google-id-token.verifier.js';

describe('rejectionReason', () => {
  it('라이브러리 오류 문구를 정해 둔 이유로 바꾸고, 토큰·내용은 남기지 않는다', () => {
    const payload = '{"sub":"1","email":"minji@example.com"}';
    const cases: [string, string][] = [
      ['Wrong recipient, payload audience != requiredAudience', 'aud'],
      ['Invalid issuer, expected one of [a], but got b', 'iss'],
      [`Token used too late, 2 > 1: ${payload}`, 'expired'],
      [`Token used too early, 1 < 2: ${payload}`, 'not-yet-valid'],
      [`Expiration time too far in future: ${payload}`, 'exp-too-far'],
      ['Invalid token signature: eyJhbGciOi.eyJzdWIi.c2ln', 'signature'],
      ['No pem found for envelope: {"kid":"x"}', 'signature'],
      ['Wrong number of segments in token: abc', 'malformed'],
      [`No issue time in token: ${payload}`, 'malformed'],
    ];
    for (const [message, reason] of cases) {
      expect(rejectionReason(new Error(message))).toBe(reason);
    }
    expect(rejectionReason('not an error')).toBe('malformed');
  });
});
