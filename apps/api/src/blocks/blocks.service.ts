// 앱이 보여 준 자리(건물 칸, 방명록 글, 소식의 응원)로 다른 회원을 차단하고, 내 차단 목록을 주고, 차단을 푼다
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import { Brackets, DataSource, In, IsNull, Not } from 'typeorm';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../neighbors/room-visit.entity.js';
import { UserNeighbor } from '../neighbors/user-neighbor.entity.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';
import { UserBlock } from './user-block.entity.js';

// 앱은 회원 번호를 모르므로 화면에 보인 자리로 회원을 가리킨다. slot은 내 건물 칸, guestbookEntryId는 방명록 글 번호,
// cheerId는 소식의 응원한 이웃(내 방 방문 줄 번호)이다
export type MemberTarget =
  { slot: number } | { guestbookEntryId: number } | { cheerId: number };

// 차단한 회원. 모습·닉네임은 읽는 때의 것이고 회원 번호는 주지 않는다. id는 차단 번호다
export type BlockedMember = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  blockedAt: Date;
};

@Injectable()
export class BlocksService {
  constructor(private readonly dataSource: DataSource) {}

  // 가리킨 회원을 차단한다. 이미 차단했으면 처음 차단한 때 그대로다. 상대에게는 알리지 않는다
  async block(userId: number, target: MemberTarget): Promise<void> {
    const blockedId = await this.member(userId, target);
    await this.dataSource.query(
      'INSERT INTO `user_blocks` (`blocker_id`, `blocked_id`, `created_at`) VALUES (?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE `created_at` = `created_at`',
      [userId, blockedId, new Date()],
    );
  }

  // 늦게 차단한 순 전부다. 모습이 없는 줄(그 사이 탈퇴해 곧 지워질 줄)은 뺀다
  async list(userId: number): Promise<BlockedMember[]> {
    const { manager } = this.dataSource;
    const blocks = await manager.find(UserBlock, {
      where: { blockerId: userId },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    const ids = blocks.map((b) => b.blockedId);
    if (ids.length === 0) return [];
    const [avatarRows, members] = await Promise.all([
      manager.findBy(UserAvatar, { userId: In(ids) }),
      manager.find(User, {
        select: { id: true, nickname: true },
        where: { id: In(ids) },
      }),
    ]);
    const avatars = new Map(
      avatarRows.map((row) => [row.userId, toAvatar(row)]),
    );
    const nicknames = new Map(members.map((m) => [m.id, m.nickname]));
    return blocks.flatMap((block) => {
      const avatar = avatars.get(block.blockedId);
      return avatar
        ? [
            {
              id: block.id,
              avatar,
              nickname: nicknames.get(block.blockedId) ?? null,
              blockedAt: block.createdAt,
            },
          ]
        : [];
    });
  }

  // 내 차단이 아니면(없는 번호, 남의 차단) 404다
  async unblock(userId: number, id: number): Promise<void> {
    const { affected } = await this.dataSource.manager.delete(UserBlock, {
      id,
      blockerId: userId,
    });
    if (!affected) throw new NotFoundException({ error: 'not-found' });
  }

  // 가리킨 자리의 회원 번호. 칸은 이웃이 사는 칸, 글은 지우지 않은 남의 글이고 내 방이나 지금 내 건물 이웃 방의 글,
  // 응원은 내 방 방문 줄 가운데 응원한 줄이어야 한다(응원 없는 방문은 소식에 누구인지 보이지 않는다). 아니면 404다
  private async member(userId: number, target: MemberTarget): Promise<number> {
    const { manager } = this.dataSource;
    let memberId: number | undefined;
    if ('slot' in target) {
      const placement = await manager.findOneBy(UserNeighbor, {
        userId,
        slot: target.slot,
      });
      memberId = placement?.neighborId;
    } else if ('guestbookEntryId' in target) {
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
      memberId = entry?.writerId;
    } else {
      const visit = await manager.findOneBy(RoomVisit, {
        id: target.cheerId,
        ownerId: userId,
        cheeredAt: Not(IsNull()),
      });
      memberId = visit?.visitorId;
    }
    if (memberId === undefined)
      throw new NotFoundException({ error: 'not-found' });
    return memberId;
  }
}
