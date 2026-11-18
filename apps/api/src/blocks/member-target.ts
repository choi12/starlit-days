// 앱이 보여 준 자리(건물 칸, 방명록 글, 소식의 응원)를 회원으로 바꾼다. 차단과 신고가 같이 쓴다
import { NotFoundException } from '@nestjs/common';
import { Brackets, type EntityManager, IsNull, Not } from 'typeorm';
import { z } from 'zod';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../neighbors/room-visit.entity.js';
import { UserNeighbor } from '../neighbors/user-neighbor.entity.js';

// 앱은 회원 번호를 모르므로 화면에 보인 자리로 회원을 가리킨다. slot은 내 건물 칸, guestbookEntryId는 방명록 글 번호,
// cheerId는 소식의 응원한 이웃(내 방 방문 줄 번호)이다
export type MemberTarget =
  { slot: number } | { guestbookEntryId: number } | { cheerId: number };

// 요청 본문에서 자리 하나를 가리키는 칸. 차단은 셋 가운데 하나만, 신고는 거기에 사유를 더해 보낸다
export const targetFields = {
  slot: { slot: z.int().min(0) },
  guestbookEntryId: { guestbookEntryId: z.int().min(1) },
  cheerId: { cheerId: z.int().min(1) },
};

// 가리킨 회원 번호와, 방명록 글을 가리켰으면 그 글
export type FoundMember = { memberId: number; entry: GuestbookEntry | null };

// 칸은 이웃이 사는 칸, 글은 지우지 않은 남의 글이고 내 방이나 지금 내 건물 이웃 방의 글,
// 응원은 내 방 방문 줄 가운데 응원한 줄이어야 한다(응원 없는 방문은 소식에 누구인지 보이지 않는다). 아니면 404다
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
  if ('guestbookEntryId' in target) {
    const entry = await manager
      .createQueryBuilder(GuestbookEntry, 'entry')
      .where('entry.id = :id', { id: target.guestbookEntryId })
      .andWhere('entry.body IS NOT NULL')
      .andWhere('entry.writerId <> :userId', { userId })
      .andWhere(
        new Brackets((room) =>
          room
            .where('entry.ownerId = :userId')
            .orWhere(
              'entry.ownerId IN (SELECT `neighbor_id` FROM `user_neighbors` WHERE `user_id` = :userId)',
            ),
        ),
      )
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
