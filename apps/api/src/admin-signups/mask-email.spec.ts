// 명단 목록의 이메일 가리기를 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { maskEmail } from './mask-email.js';

describe('maskEmail', () => {
  it('앞 두 글자와 도메인만 남긴다', () => {
    expect(maskEmail('demo-a1b2c3@example.com')).toBe('de•••@example.com');
  });

  it('짧은 주소는 덜 보여 주고, 가린 길이는 늘 같다', () => {
    expect(maskEmail('abc@example.com')).toBe('ab•••@example.com');
    expect(maskEmail('ab@example.com')).toBe('a•••@example.com');
    expect(maskEmail('a@example.com')).toBe('•••@example.com');
  });
});
