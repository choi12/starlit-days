// 회원끼리 서로 수락하는 친구: 신청(상대도 신청했으면 바로 친구), 받아 주기·거절·취소, 친구 목록과 창문 불빛, 끊기, 본 시각과 새 친구 소식
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThan,
  Not,
} from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
import { UserBlock } from '../blocks/user-block.entity.js';
import { sameVillage } from '../demo/same-village.js';
import { litToday } from '../todos/lit-today.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';
import { FriendRequest } from './friend-request.entity.js';
import { hasNewFriends } from './friend-news.js';
import { Friendship } from './friendship.entity.js';
import { cutTies, pairTransaction } from './member-pair.js';

// 한 회원의 친구 수. 친구 목록과 창문 불빛을 한 번에 받을 크기로 묶는다
export const FRIEND_LIMIT = 100;
// 한 회원이 24시간에 신청을 보낼 수 있는 사람 수. 취소한 신청도 센다(보내고 취소하기를 되풀이해 피하지 못하게)
export const FRIEND_REQUEST_DAILY_LIMIT = 50;
// 받은·보낸 신청 목록에 주는 수(늦은 순)
export const FRIEND_REQUEST_LIST_SIZE = 100;
const DAY_MS = 24 * 60 * 60_000;

// 방 화면에서 본 나와 방 주인 사이. sent는 내가 보낸 신청(상대가 거절했어도 sent다), received는 상대가 보내고 내가 거절하지 않은 신청이다
export type FriendRelation = 'none' | 'sent' | 'received' | 'friends';

// 친구 한 명. 모습·닉네임은 읽는 때의 것이고 lit은 그 친구의 오늘 창문 불빛이다. roomKey로 친구 방을 열고 친구를 끊는다.
// 회원 번호는 주지 않는다
export type Friend = {
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  lit: boolean;
};

// 받은·보낸 신청 하나. id는 신청 번호로, 받아 주기·거절·취소할 때 가리킨다
export type FriendRequestView = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  requestedAt: Date;
};

// 핸들로 찾은 회원. 다른 회원에게 핸들은 보이지 않으므로 넣지 않는다. roomKey로 그 방을 열어 신청한다
export type HandleMatch = {
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
};

// friends는 불 켜진 친구 먼저, 그다음 늦게 친구가 된 순이다. received·sent는 늦게 신청한 순이다.
// latest는 가장 늦은 친구 소식(받은 신청, 내 신청을 받아 준 친구)의 시각이고, 앱이 친구 화면을 본 뒤 이 값으로 본 시각을 남긴다
export type Friends = {
  friends: Friend[];
  received: FriendRequestView[];
  sent: FriendRequestView[];
  latest: Date | null;
};

@Injectable()
export class FriendsService {
  constructor(private readonly dataSource: DataSource) {}

  async relation(userId: number, otherId: number): Promise<FriendRelation> {
    const { manager } = this.dataSource;
    const [friends, requests] = await Promise.all([
      manager.existsBy(Friendship, { userId, friendId: otherId }),
      manager.find(FriendRequest, {
        select: { id: true, requesterId: true },
        where: [
          { requesterId: userId, recipientId: otherId, canceledAt: IsNull() },
          {
            requesterId: otherId,
            recipientId: userId,
            canceledAt: IsNull(),
            rejectedAt: IsNull(),
          },
        ],
      }),
    ]);
    if (friends) return 'friends';
    if (requests.some((r) => r.requesterId === userId)) return 'sent';
    return requests.length > 0 ? 'received' : 'none';
  }

  // 방 화면에서 방 주인에게 신청한다. 상대가 나에게 보낸 신청이 살아 있으면(상대가 취소하지 않았으면. 내가 거절한 신청도
  // 상대에게는 아직 「신청했어요」다) 서로 원하는 것이라 바로 친구가 된다. 이미 신청했거나 친구면 결과가 같다.
  // 어느 쪽이든 차단했으면 404, 내 친구가 FRIEND_LIMIT명이면 409, 24시간 한도를 넘으면 429다.
  // 취소한 신청을 다시 보내면 같은 줄을 지금 신청한 것으로 되살린다(거절한 때는 그대로라 거절한 사람에게는 보이지 않는다)
  async request(
    userId: number,
    otherId: number,
  ): Promise<{ status: 'sent' | 'friends' }> {
    const now = new Date();
    const status = await pairTransaction(
      this.dataSource,
      userId,
      otherId,
      async (manager) => {
        const blocked = await manager.exists(UserBlock, {
          where: [
            { blockerId: userId, blockedId: otherId },
            { blockerId: otherId, blockedId: userId },
          ],
        });
        if (blocked) throw new NotFoundException({ error: 'not-found' });
        if (await manager.existsBy(Friendship, { userId, friendId: otherId }))
          return 'friends';
        const theirs = await manager.existsBy(FriendRequest, {
          requesterId: otherId,
          recipientId: userId,
          canceledAt: IsNull(),
        });
        if (theirs) {
          await this.befriend(manager, otherId, userId, now);
          return 'friends';
        }
        const mine = await manager.findOneBy(FriendRequest, {
          requesterId: userId,
          recipientId: otherId,
        });
        if (mine && mine.canceledAt === null) return 'sent';
        if ((await this.count(manager, userId)) >= FRIEND_LIMIT)
          throw new ConflictException({ error: 'friend-limit' });
        // 같은 사람에게 다시 보내는 것은 새 사람이 아니라서 다른 사람에게 보낸 신청만 센다
        const daily = await manager.countBy(FriendRequest, {
          requesterId: userId,
          recipientId: Not(otherId),
          requestedAt: MoreThan(new Date(now.getTime() - DAY_MS)),
        });
        if (daily >= FRIEND_REQUEST_DAILY_LIMIT)
          throw new HttpException(
            { error: 'daily-limit' },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        if (mine) {
          await manager.update(
            FriendRequest,
            { id: mine.id },
            { requestedAt: now, canceledAt: null },
          );
        } else {
          await manager.insert(FriendRequest, {
            requesterId: userId,
            recipientId: otherId,
            requestedAt: now,
            rejectedAt: null,
            canceledAt: null,
          });
        }
        return 'sent';
      },
    );
    await this.purge(now);
    return { status };
  }

  // 나에게 보이는 받은 신청(거절·취소하지 않은 것)을 받아 준다. 아니면 404, 한도에 걸리면 409다
  async accept(userId: number, id: number): Promise<void> {
    const pending = { id, recipientId: userId, ...open() };
    const request = await this.dataSource.manager.findOneBy(
      FriendRequest,
      pending,
    );
    if (!request) throw new NotFoundException({ error: 'not-found' });
    await pairTransaction(
      this.dataSource,
      userId,
      request.requesterId,
      async (manager) => {
        // 잠그기 전에 상대가 취소했거나 둘 사이를 차단(신청 줄을 지운다)했을 수 있다
        if (!(await manager.existsBy(FriendRequest, pending)))
          throw new NotFoundException({ error: 'not-found' });
        await this.befriend(manager, request.requesterId, userId, new Date());
      },
    );
  }

  // 받은 사람에게서만 사라지고 신청한 사람에게는 「신청했어요」로 남는다. 어느 쪽에도 알리지 않는다
  async reject(userId: number, id: number): Promise<void> {
    const { affected } = await this.dataSource.manager.update(
      FriendRequest,
      { id, recipientId: userId, ...open() },
      { rejectedAt: new Date() },
    );
    if (!affected) throw new NotFoundException({ error: 'not-found' });
  }

  // 내가 보낸 취소하지 않은 신청을 취소한다. 줄은 24시간 신청 수와 거절 기억을 위해 남긴다
  async cancel(userId: number, id: number): Promise<void> {
    const { affected } = await this.dataSource.manager.update(
      FriendRequest,
      { id, requesterId: userId, canceledAt: IsNull() },
      { canceledAt: new Date() },
    );
    if (!affected) throw new NotFoundException({ error: 'not-found' });
  }

  // 방 화면에서 그 회원에게 보낸 취소하지 않은 신청을 취소한다. 보낸 신청이 없으면(친구가 됐거나 이미 취소했으면) 404다
  async cancelTo(userId: number, otherId: number): Promise<void> {
    const { affected } = await this.dataSource.manager.update(
      FriendRequest,
      { requesterId: userId, recipientId: otherId, canceledAt: IsNull() },
      { canceledAt: new Date() },
    );
    if (!affected) throw new NotFoundException({ error: 'not-found' });
  }

  // 친구를 끊는다(두 줄을 지운다). 친구가 아니면 404이고, 상대에게는 알리지 않는다
  async unfriend(userId: number, roomKey: string): Promise<void> {
    const { manager } = this.dataSource;
    const friend = await manager.findOne(User, {
      select: { id: true },
      where: { roomKey },
    });
    const { affected } = friend
      ? await manager.delete(Friendship, [
          { userId, friendId: friend.id },
          { userId: friend.id, friendId: userId },
        ])
      : { affected: 0 };
    if (!affected) throw new NotFoundException({ error: 'not-found' });
  }

  // 핸들이 정확히 같은 다른 회원. 없거나, 나이거나, 어느 쪽이든 차단했거나, 아직 모습을 고르지 않았으면 404다.
  // 비슷한 핸들 목록은 모르는 사람을 훑어보는 길이 되어 주지 않는다
  async findByHandle(userId: number, handle: string): Promise<HandleMatch> {
    const { manager } = this.dataSource;
    const member = await manager
      .createQueryBuilder(User, 'member')
      .select(['member.id', 'member.nickname', 'member.roomKey'])
      .where('member.handle = :handle', { handle })
      .andWhere('member.id <> :userId', { userId })
      .andWhere(`NOT ${blockedBetween('member.id', ':userId')}`)
      .andWhere(sameVillage('member.id', ':userId'))
      .getOne();
    const avatar =
      member && (await manager.findOneBy(UserAvatar, { userId: member.id }));
    if (!member || !avatar) throw new NotFoundException({ error: 'not-found' });
    return {
      avatar: toAvatar(avatar),
      nickname: member.nickname,
      roomKey: member.roomKey,
    };
  }

  async list(userId: number): Promise<Friends> {
    const { manager } = this.dataSource;
    const [friendships, received, sent] = await Promise.all([
      manager.find(Friendship, {
        where: { userId },
        order: { createdAt: 'DESC', friendId: 'DESC' },
      }),
      manager.find(FriendRequest, {
        where: { recipientId: userId, ...open() },
        order: { requestedAt: 'DESC', id: 'DESC' },
        take: FRIEND_REQUEST_LIST_SIZE,
      }),
      manager.find(FriendRequest, {
        where: { requesterId: userId, canceledAt: IsNull() },
        order: { requestedAt: 'DESC', id: 'DESC' },
        take: FRIEND_REQUEST_LIST_SIZE,
      }),
    ]);
    const friendIds = friendships.map((f) => f.friendId);
    const ids = [
      ...new Set([
        ...friendIds,
        ...received.map((r) => r.requesterId),
        ...sent.map((r) => r.recipientId),
      ]),
    ];
    if (ids.length === 0)
      return { friends: [], received: [], sent: [], latest: null };
    const [avatarRows, members, lit] = await Promise.all([
      manager.findBy(UserAvatar, { userId: In(ids) }),
      manager.find(User, {
        select: { id: true, nickname: true, roomKey: true },
        where: { id: In(ids) },
      }),
      litToday(manager, friendIds, new Date()),
    ]);
    const avatars = new Map(
      avatarRows.map((row) => [row.userId, toAvatar(row)]),
    );
    const byId = new Map(members.map((m) => [m.id, m]));
    // 모습이 없는 회원(그 사이 탈퇴해 곧 지워질 줄)은 뺀다
    const member = (id: number) => {
      const avatar = avatars.get(id);
      const found = byId.get(id);
      return avatar && found
        ? { avatar, nickname: found.nickname, roomKey: found.roomKey }
        : null;
    };
    const requestViews = (
      rows: FriendRequest[],
      other: (row: FriendRequest) => number,
    ) =>
      rows.flatMap((row) => {
        const shown = member(other(row));
        return shown
          ? [{ id: row.id, ...shown, requestedAt: row.requestedAt }]
          : [];
      });
    const friends = friendships.flatMap((f) => {
      const shown = member(f.friendId);
      return shown ? [{ ...shown, lit: lit.has(f.friendId) }] : [];
    });
    const news = [
      ...received.map((r) => r.requestedAt),
      ...friendships.filter((f) => f.accepted).map((f) => f.createdAt),
    ];
    return {
      friends: [
        ...friends.filter((f) => f.lit),
        ...friends.filter((f) => !f.lit),
      ],
      received: requestViews(received, (r) => r.requesterId),
      sent: requestViews(sent, (r) => r.recipientId),
      latest: news.reduce<Date | null>(
        (max, at) => (max && max >= at ? max : at),
        null,
      ),
    };
  }

  // 친구 화면에서 본 가장 늦은 친구 소식 시각을 남긴다. 지금보다 늦은 값은 지금으로 줄이고, 이미 남긴 값보다 이르면 그대로 둔다
  async markSeen(userId: number, latest: Date): Promise<void> {
    const now = new Date();
    const seen = latest > now ? now : latest;
    await this.dataSource.query(
      'UPDATE `users` SET `friends_seen_at` = GREATEST(COALESCE(`friends_seen_at`, ?), ?) WHERE `id` = ?',
      [seen, seen, userId],
    );
  }

  hasUnseen(userId: number): Promise<boolean> {
    return hasNewFriends(this.dataSource.manager, userId);
  }

  // 둘을 친구로 잇는다. requesterId가 먼저 신청한 사람이고 그 사람의 줄이 새 친구 소식이다.
  // 받아 주는 사람(recipientId)의 친구가 한도면 friend-limit, 신청한 사람이 한도면 their-friend-limit으로 409다
  private async befriend(
    manager: EntityManager,
    requesterId: number,
    recipientId: number,
    now: Date,
  ): Promise<void> {
    if ((await this.count(manager, recipientId)) >= FRIEND_LIMIT)
      throw new ConflictException({ error: 'friend-limit' });
    if ((await this.count(manager, requesterId)) >= FRIEND_LIMIT)
      throw new ConflictException({ error: 'their-friend-limit' });
    await cutTies(manager, requesterId, recipientId);
    await manager.insert(Friendship, [
      {
        userId: requesterId,
        friendId: recipientId,
        createdAt: now,
        accepted: true,
      },
      {
        userId: recipientId,
        friendId: requesterId,
        createdAt: now,
        accepted: false,
      },
    ]);
  }

  private count(manager: EntityManager, userId: number): Promise<number> {
    return manager.countBy(Friendship, { userId });
  }

  // 거절되지 않고 취소된 신청은 24시간 신청 수에 더 세지 않게 되면 지운다(거절한 신청은 기억해야 해서 남긴다).
  // 범위 삭제가 신청을 바꾸는 요청과 잠금을 다투지 않게 트랜잭션 밖에서 부른다
  private async purge(now: Date): Promise<void> {
    await this.dataSource.manager.delete(FriendRequest, {
      canceledAt: Not(IsNull()),
      rejectedAt: IsNull(),
      requestedAt: LessThanOrEqual(new Date(now.getTime() - DAY_MS)),
    });
  }
}

// 받은 사람에게 보이는 신청(거절·취소하지 않은 것)
function open() {
  return { rejectedAt: IsNull(), canceledAt: IsNull() };
}
