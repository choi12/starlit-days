// MySQL 오류 가운데 코드가 따로 처리하는 것을 알아본다
import { QueryFailedError } from 'typeorm';

// 고유 키나 기본 키가 겹친 MySQL 오류(1062)인지 본다
export function isDuplicateEntry(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: unknown }).code === 'ER_DUP_ENTRY'
  );
}

// 교착으로 트랜잭션이 되돌려진 MySQL 오류(1213)인지 본다. 트랜잭션을 처음부터 다시 하면 된다
export function isDeadlock(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: unknown }).code === 'ER_LOCK_DEADLOCK'
  );
}
