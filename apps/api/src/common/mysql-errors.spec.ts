// 교착이면 트랜잭션을 한 번만 다시 하는지를 DB 없이 확인하는 단위 테스트
import { QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { retryOnDeadlock } from './mysql-errors.js';

const mysqlError = (code: string) =>
  new QueryFailedError(
    'UPDATE users',
    [],
    Object.assign(new Error(code), { code }),
  );

describe('retryOnDeadlock', () => {
  it('교착이면 처음부터 한 번 다시 하고 그 결과를 준다', async () => {
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(mysqlError('ER_LOCK_DEADLOCK'))
      .mockResolvedValueOnce('done');
    await expect(retryOnDeadlock(run)).resolves.toBe('done');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('다시 해도 교착이면 더 하지 않고 그 오류로 끝난다', async () => {
    const deadlock = mysqlError('ER_LOCK_DEADLOCK');
    const run = vi.fn<() => Promise<string>>().mockRejectedValue(deadlock);
    await expect(retryOnDeadlock(run)).rejects.toBe(deadlock);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('교착이 아닌 오류는 다시 하지 않는다', async () => {
    const duplicate = mysqlError('ER_DUP_ENTRY');
    const run = vi.fn<() => Promise<string>>().mockRejectedValue(duplicate);
    await expect(retryOnDeadlock(run)).rejects.toBe(duplicate);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
