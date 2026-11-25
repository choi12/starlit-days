// 한 회원의 값을 세거나 바꾸는 요청이 차례로 돌게, 그 회원 행을 쓰기 잠금으로 읽은 트랜잭션에서 일을 한다
import { UnauthorizedException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import { retryOnDeadlock } from '../common/mysql-errors.js';
import { User } from './user.entity.js';

// READ COMMITTED 트랜잭션에서 회원 행을 쓰기 잠금으로 읽고 work를 한다. READ COMMITTED라 잠금을 얻은 뒤의 읽기가
// 먼저 끝난 요청의 결과를 본다. 내 회원 행을 잠근 채 다른 회원 행을 외래 키로 가리키면(방명록 쓰기, 이웃 넣기 등)
// 외래 키 검사의 공유 잠금이 같은 일을 하는 상대와 엇갈려 교착이 날 수 있어서, 그때는 처음부터 한 번 다시 한다.
// 세션 검사 뒤 계정이 지워졌으면 401이다
export function memberTransaction<T>(
  dataSource: DataSource,
  userId: number,
  work: (manager: EntityManager, user: User) => Promise<T>,
): Promise<T> {
  return retryOnDeadlock(() =>
    dataSource.transaction('READ COMMITTED', async (manager) => {
      const user = await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new UnauthorizedException({ error: 'unauthenticated' });
      return work(manager, user);
    }),
  );
}
