// 앱이 보여 준 자리(건물 칸, 방 열쇠, 방명록 글, 소식의 응원)를 회원으로 바꾼다. 차단과 신고가 같이 쓴다
import { NotFoundException } from '@nestjs/common';
import { ROOM_KEY_PATTERN } from '@starlit-days/shared';
import { type EntityManager, IsNull, Not } from 'typeorm';
import { z } from 'zod';
import { sameVillage } from '../demo/same-village.js';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../neighbors/room-visit.entity.js';
import { UserNeighbor } from '../neighbors/user-neighbor.entity.js';
import { User } from '../users/user.entity.js';
import { blockedBetween } from './blocked-between.js';

// 앱은 회원 번호를 모르므로 화면에 보인 자리로 회원을 가리킨다. slot은 내 건물 칸, roomKey는 열쇠로 연 이웃 방의 주인,
// guestbookEntryId는 방명록 글 번호, cheerId는 소식의 응원한 이웃(내 방 방문 줄 번호)이다
export type MemberTarget =
  | { slot: number }
  | { roomKey: string }
  | { guestbookEntryId: number }
  | { cheerId: number };

// 요청 본문에서 자리 하나를 가리키는 칸. 차단은 넷 가운데 하나만, 신고는 거기에 사유를 더해 보낸다
export const targetFields = {
  slot: { slot: z.int().min(0) },
  roomKey: { roomKey: z.string().regex(ROOM_KEY_PATTERN) },
  guestbookEntryId: { guestbookEntryId: z.int().min(1) },
  cheerId: { cheerId: z.int().min(1) },
};

// 가리킨 회원 번호와, 방명록 글을 가리켰으면 그 글
export type FoundMember = { memberId: number; entry: GuestbookEntry | null };

// 칸은 이웃이 사는 칸, 열쇠는 맞는 다른 회원, 글은 지우지 않은 남의 글이고 방 주인과 나 사이에 차단이 없는 글
// (열쇠로 건너가며 어느 방명록이든 볼 수 있다)이며 비밀글이면 내 방의 글(다른 사람은 글을 보지 못한다), 응원은 내 방 방문 줄 가운데 응원한 줄이어야 한다
// (응원 없는 방문은 소식에 누구인지 보이지 않는다). 아니면 404다
export async function findMember(
  manager: EntityManager,
  userId: number,
  target: MemberTarget,
): Promise<FoundMember> {
  if ('slot' in target) {
    const placement = await manager.findOneBy(UserNeighbor, {
      userId,
      slot: target.slot,
    });
    return found(placement?.neighborId, null);
  }
  if ('roomKey' in target) {
    const owner = await manager
      .createQueryBuilder(User, 'owner')
      .select('owner.id')
      .where('owner.roomKey = :roomKey', { roomKey: target.roomKey })
      .andWhere('owner.id <> :userId', { userId })
      .andWhere(sameVillage('owner.id', ':userId'))
      .getOne();
    return found(owner?.id, null);
  }
  if ('guestbookEntryId' in target) {
    const entry = await manager
      .createQueryBuilder(GuestbookEntry, 'entry')
      .where('entry.id = :id', { id: target.guestbookEntryId })
      .andWhere('entry.body IS NOT NULL')
      .andWhere('entry.writerId <> :userId', { userId })
      .andWhere(`NOT ${blockedBetween('entry.ownerId', ':userId')}`)
      .andWhere('(entry.secret = FALSE OR entry.ownerId = :userId)')
      .andWhere(sameVillage('entry.writerId', ':userId'))
      .getOne();
    return found(entry?.writerId, entry);
  }
  const visit = await manager.findOneBy(RoomVisit, {
    id: target.cheerId,
    ownerId: userId,
    cheeredAt: Not(IsNull()),
  });
  return found(visit?.visitorId, null);
}

function found(
  memberId: number | undefined,
  entry: GuestbookEntry | null,
): FoundMember {
  if (memberId === undefined)
    throw new NotFoundException({ error: 'not-found' });
  return { memberId, entry };
}
