// 앱 세션의 30일 전체 시간 제한을 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import {
  isUserSessionExpired,
  USER_SESSION_MS,
} from './user-sessions.service.js';

describe('isUserSessionExpired', () => {
  const createdAt = new Date('2026-11-01T00:00:00Z');

  it('만든 지 30일이 되는 순간 끝나고, 쓰지 않은 시간은 보지 않는다', () => {
    const start = createdAt.getTime();
    expect(USER_SESSION_MS).toBe(30 * 24 * 60 * 60 * 1000);
    expect(isUserSessionExpired({ createdAt }, start)).toBe(false);
    expect(
      isUserSessionExpired({ createdAt }, start + USER_SESSION_MS - 1),
    ).toBe(false);
    expect(isUserSessionExpired({ createdAt }, start + USER_SESSION_MS)).toBe(
      true,
    );
  });
});
