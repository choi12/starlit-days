// 키울 물건을 방의 칸에 놓는 요청(할 일 만들기·고치기, 물건 배치)이 같이 쓰는 잠금과 빈 칸 찾기
import { UnauthorizedException } from '@nestjs/common';
import { ROOM_ITEM_SLOTS, type RoomItemKind } from '@starlit-days/pixel-art';
import { type EntityManager, IsNull, Not } from 'typeorm';
import { User } from '../users/user.entity.js';
import { Todo } from './todo.entity.js';

// 한 회원의 물건 칸을 정하는 요청이 차례로 돌게 회원 행을 쓰기 잠금으로 읽는다.
// 트랜잭션은 READ COMMITTED라 잠금을 얻은 뒤의 읽기가 먼저 끝난 요청이 놓은 칸을 본다
export async function lockItems(manager: EntityManager, userId: number) {
  const user = await manager.findOne(User, {
    where: { id: userId },
    lock: { mode: 'pessimistic_write' },
  });
  // 세션 검사 뒤 계정이 지워진 요청
  if (!user) throw new UnauthorizedException({ error: 'unauthenticated' });
}

// 그 종류의 칸 중 비어 있는 앞 칸. 지운 할 일의 물건도 칸을 차지한다. 모두 차면 null(방에 놓이지 않는다)
export async function freeSlot(
  manager: EntityManager,
  userId: number,
  kind: RoomItemKind,
): Promise<number | null> {
  const placed = await manager.find(Todo, {
    select: { itemSlot: true },
    where: { userId, itemKind: kind, itemSlot: Not(IsNull()) },
  });
  const taken = new Set(placed.map(({ itemSlot }) => itemSlot));
  for (let slot = 0; slot < ROOM_ITEM_SLOTS[kind]; slot++) {
    if (!taken.has(slot)) return slot;
  }
  return null;
}
