// 앱이 보여 준 자리(건물 칸, 방 열쇠, 방명록 글, 소식의 응원)로 다른 회원을 차단하고(친구·친구 신청을 지운다), 내 차단 목록을 주고, 차단을 푼다
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import { DataSource, In } from 'typeorm';
import { cutTies, pairTransaction } from '../friends/member-pair.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';
import { findMember, type MemberTarget } from './member-target.js';
import { UserBlock } from './user-block.entity.js';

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

  // 가리킨 회원을 차단한다. 이미 차단했으면 처음 차단한 때 그대로다. 상대에게는 알리지 않는다.
  // 같은 트랜잭션에서 둘 사이의 친구와 신청(거절 기억 포함)을 지운다. 차단을 풀어도 돌아오지 않는다.
  // 친구 신청·받아 주기와 같은 두 회원 행 잠금이라 차단한 사이에 친구나 신청이 새로 생기지 않는다
  async block(userId: number, target: MemberTarget): Promise<void> {
    const { memberId: blockedId } = await findMember(
      this.dataSource.manager,
      userId,
      target,
    );
    await pairTransaction(
      this.dataSource,
      userId,
      blockedId,
      async (manager) => {
        await manager.query(
          'INSERT INTO `user_blocks` (`blocker_id`, `blocked_id`, `created_at`) VALUES (?, ?, ?) ' +
            'ON DUPLICATE KEY UPDATE `created_at` = `created_at`',
          [userId, blockedId, new Date()],
        );
        await cutTies(manager, userId, blockedId);
      },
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
}
