// 한 시간마다 도는 정리가 하나가 실패해도 나머지를 지우고, 실패는 값 없이 로그에만 남기며, 앞 정리가 끝나지 않으면 건너뛰는지 DB 없이 확인하는 단위 테스트
import { Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLEANUP_INTERVAL_MS, CleanupService } from './cleanup.service.js';

function deadlock(): QueryFailedError {
  return new QueryFailedError(
    'DELETE FROM `user_sessions` WHERE created_at <= ?',
    ['2026-10-25T00:00:00.000Z'],
    Object.assign(new Error('Deadlock found'), {
      code: 'ER_LOCK_DEADLOCK',
      errno: 1213,
      sqlState: '40001',
    }),
  );
}

function services() {
  const purges = {
    sessions: vi.fn(async () => {}),
    records: vi.fn(async () => ({})),
    news: vi.fn(async () => {}),
    demo: vi.fn(async () => {}),
    friends: vi.fn(async () => {}),
  };
  const service = new CleanupService(
    { manager: { delete: purges.records } } as never,
    { deleteExpired: purges.sessions } as never,
    { purge: purges.news } as never,
    { purge: purges.demo } as never,
    { purge: purges.friends } as never,
  );
  return { service, purges };
}

describe('CleanupService', () => {
  const logged = vi
    .spyOn(Logger.prototype, 'error')
    .mockImplementation(() => {});

  beforeEach(() => {
    logged.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('하나가 실패해도 나머지를 지우고, 실패는 코드와 번호만 로그에 남긴다', async () => {
    const { service, purges } = services();
    purges.sessions.mockRejectedValueOnce(deadlock());
    const now = new Date('2026-11-24T00:00:00Z');
    await service.run(now);
    for (const purge of [purges.news, purges.demo, purges.friends])
      expect(purge).toHaveBeenCalledWith(now);
    // 신고·정지 기록·다시 가입 막기
    expect(purges.records).toHaveBeenCalledTimes(3);
    expect(logged.mock.calls).toEqual([
      ['끝난 세션 정리 실패: DB 오류 ER_LOCK_DEADLOCK (errno 1213)'],
    ]);
  });

  it('켤 때 한 번, 그 뒤 한 시간마다 돌고, 앞 정리가 끝나지 않았으면 그 차례는 건너뛴다', async () => {
    vi.useFakeTimers();
    const { service } = services();
    let finish = () => {};
    const run = vi.spyOn(service, 'run').mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    service.start();
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);
    finish();
    await service.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
