// Authorization 헤더에서 Bearer 토큰을 읽는 규칙을 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { readBearerToken } from './user-session.guard.js';

describe('readBearerToken', () => {
  const token = 'A'.repeat(43);

  it('Bearer 뒤의 base64url 토큰을 읽고, 방식 이름의 대소문자는 가리지 않는다', () => {
    expect(readBearerToken(`Bearer ${token}`)).toBe(token);
    expect(readBearerToken(`bearer ${token}`)).toBe(token);
    expect(readBearerToken('Bearer a-b_c')).toBe('a-b_c');
  });

  it('없거나 다른 방식이거나 모양이 틀리면 null', () => {
    for (const header of [
      undefined,
      '',
      'Bearer',
      'Bearer ',
      `Basic ${token}`,
      `Bearer ${token} extra`,
      'Bearer abc=',
      `Bearer ${'A'.repeat(65)}`,
    ]) {
      expect(readBearerToken(header), String(header)).toBeNull();
    }
  });
});
