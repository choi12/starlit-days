// 두 회원 사이를 바꾸는 일(친구 신청·수락, 차단)을 두 회원 행을 잠근 트랜잭션에서 하고, 친구가 될 때와 차단할 때 둘 사이의 줄을 정리한다. 친구와 차단이 같이 쓴다
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { type DataSource, type EntityManager, In, IsNull } from 'typeorm';
import { isDeadlock } from '../common/mysql-errors.js';
import { User } from '../users/user.entity.js';
import { FriendRequest } from './friend-request.entity.js';
import { Friendship } from './friendship.entity.js';

// 두 회원 행을 번호 순으로 쓰기 잠금으로 읽고 work를 한다. 두 회원 사이를 바꾸는 요청끼리 차례로 돌고(READ COMMITTED라
// 잠금을 얻은 뒤의 읽기가 먼저 끝난 요청의 결과를 본다), 같은 차례로 잠가서 서로 기다리다 멈추지 않는다.
// 한 회원 행을 잠그고 다른 회원 행을 외래 키로 가리키는 요청(방명록 쓰기 등)과는 교착이 날 수 있어서, 그때는 처음부터 한 번 다시 한다.
// 요청한 회원(userId)이 그 사이 탈퇴했으면 401, 상대(otherId)가 탈퇴했으면 404다
export async function pairTransaction<T>(
  dataSource: DataSource,
  userId: number,
  otherId: number,
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  const run = () =>
    dataSource.transaction('READ COMMITTED', async (manager) => {
      const locked = await manager.find(User, {
        select: { id: true },
        where: { id: In([userId, otherId]) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const ids = new Set(locked.map((m) => m.id));
      if (!ids.has(userId))
        throw new UnauthorizedException({ error: 'unauthenticated' });
      if (!ids.has(otherId))
        throw new NotFoundException({ error: 'not-found' });
      return work(manager);
    });
  try {
    return await run();
  } catch (error) {
    if (!isDeadlock(error)) throw error;
    return run();
  }
}

// 친구가 되기 직전에 부른다. 둘 사이의 친구 두 줄과 신청 줄(양방향, 거절·취소한 줄 포함)을 지운다
export async function clearTies(
  manager: EntityManager,
  a: number,
  b: number,
): Promise<void> {
  await manager.delete(FriendRequest, requestsBetween(a, b));
  await manager.delete(Friendship, friendshipsBetween(a, b));
}

// 차단할 때 부른다. 둘 사이의 친구 두 줄을 지우고, 살아 있는(거절·취소하지 않은) 신청은 지금 취소한 것으로 바꾼다.
// 신청 줄을 지우지 않아서 거절한 기억이 남고(차단을 풀어도 거절한 사람에게 다시 뜨지 않는다), 취소한 신청은 24시간 신청 수에
// 계속 센다(지우면 「보내고 차단·해제」로 하루 한도를 피할 수 있다). 취소한 신청은 관계·목록·새 소식 어디에도 보이지 않는다
export async function cutTies(
  manager: EntityManager,
  a: number,
  b: number,
  now: Date,
): Promise<void> {
  await manager.update(
    FriendRequest,
    requestsBetween(a, b).map((pair) => ({
      ...pair,
      rejectedAt: IsNull(),
      canceledAt: IsNull(),
    })),
    { canceledAt: now },
  );
  await manager.delete(Friendship, friendshipsBetween(a, b));
}

function requestsBetween(a: number, b: number) {
  return [
    { requesterId: a, recipientId: b },
    { requesterId: b, recipientId: a },
  ];
}

function friendshipsBetween(a: number, b: number) {
  return [
    { userId: a, friendId: b },
    { userId: b, friendId: a },
  ];
}
