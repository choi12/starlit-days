// MySQL 오류 가운데 코드가 따로 처리하는 것을 알아보고(교착이면 트랜잭션을 다시 한다), 오류를 로그에 남길 때 회원의 값이 든 DB 오류 내용을 뺀다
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

// 트랜잭션 하나(run)를 하고, 교착으로 되돌려지면 처음부터 한 번 다시 한다. 다시 해도 교착이면 그 오류로 끝난다.
// run은 다시 불려도 되게 DB 밖의 것(바깥 변수, 외부 호출)을 바꾸지 않는다
export async function retryOnDeadlock<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isDeadlock(error)) throw error;
    return run();
  }
}

// 로그에 남길 오류 설명. MySQL 오류는 메시지(ER_DUP_ENTRY는 겹친 값)와 TypeORM이 붙인 SQL·매개변수에 회원의 값이
// 들어 있어서 코드와 번호만 남긴다. 그 밖의 오류는 스택이다
export function describeError(error: unknown): string {
  const driver = error instanceof QueryFailedError ? error.driverError : error;
  if (error instanceof QueryFailedError || isMysqlError(driver)) {
    const { code, errno } = (driver ?? {}) as {
      code?: unknown;
      errno?: unknown;
    };
    return `DB 오류 ${String(code)} (errno ${String(errno)})`;
  }
  return error instanceof Error
    ? (error.stack ?? error.message)
    : String(error);
}

// 서버가 돌려준 MySQL 오류(mysql2)에는 sqlState가 있다
function isMysqlError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'sqlState' in error;
}
