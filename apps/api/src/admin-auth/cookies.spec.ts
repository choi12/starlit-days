// 가드가 쓰는 쿠키 읽기가 이름이 겹치거나 비슷한 쿠키 사이에서 제 값을 고르는지 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { readCookie, SESSION_COOKIE } from './cookies.js';

describe('readCookie', () => {
  it('이름이 정확히 같은 쿠키의 값을 공백 없이 돌려준다', () => {
    expect(
      readCookie(`theme=dark;  ${SESSION_COOKIE}=abc ; x=1`, SESSION_COOKIE),
    ).toBe('abc');
  });

  it('이름이 비슷한 쿠키는 고르지 않는다', () => {
    expect(
      readCookie(
        `${SESSION_COOKIE}_old=a; x${SESSION_COOKIE}=b`,
        SESSION_COOKIE,
      ),
    ).toBeUndefined();
  });

  it('같은 이름이 여럿이면 앞의 것을 쓴다(@Cookies()와 같다)', () => {
    expect(
      readCookie(
        `${SESSION_COOKIE}=first; ${SESSION_COOKIE}=second`,
        SESSION_COOKIE,
      ),
    ).toBe('first');
  });

  it('헤더가 없거나 = 없는 조각만 있으면 undefined', () => {
    expect(readCookie(undefined, SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(SESSION_COOKIE, SESSION_COOKIE)).toBeUndefined();
  });
});
