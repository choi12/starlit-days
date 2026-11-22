// 「이웃」 탭 건물의 칸 번호나 방명록·소식에서 받은 방 열쇠로 이웃 방을 구경하고(방문을 기록한다) 응원하고 방명록을 보고 쓰고 친구 신청을 보낸다
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import { DataSource, In } from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
import { sameVillage } from '../demo/same-village.js';
import {
  type FriendRelation,
  FriendsService,
} from '../friends/friends.service.js';
import type { GuestbookPost } from '../guestbook/guestbook-body.js';
import {
  type GuestbookEntryView,
  type GuestbookPage,
  GuestbookService,
} from '../guestbook/guestbook.service.js';
import { NewsService } from '../news/news.service.js';
import { type Room, RoomsService } from '../rooms/rooms.service.js';
import { todayFor } from '../todos/days.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';
import { RoomVisit } from './room-visit.entity.js';
import { UserNeighbor } from './user-neighbor.entity.js';

// 이웃 방. 주인의 모습·닉네임·유리병의 별 수·놓인 물건·방 꾸미기와, 오늘(방 주인의 하루) 내가 응원했는지, 나와 주인의 친구 사이다.
// 닉네임은 닉네임이 생기기 전에 건물에 들어온 이웃이 아직 짓지 않았으면 null이다. 주인의 회원 번호와 펫 이름은 주지 않는다
export type NeighborRoom = Room & {
  avatar: Avatar;
  nickname: string | null;
  cheered: boolean;
  friend: FriendRelation;
};

// 이웃 방의 방명록 한 쪽과, 나와 방 주인이 친구인지(앱이 비밀글 체크를 보일지 정한다. 쓸 때 서버가 다시 본다)
export type NeighborGuestbookPage = GuestbookPage & { friend: boolean };

// 이웃 방을 가리키는 값. slot은 내 건물의 이웃 칸, roomKey는 방명록 글·소식의 응원한 이웃에 담긴 그 회원의 방 열쇠다
export type RoomRef = { slot: number } | { roomKey: string };

type Visit = { ownerId: number; nickname: string | null; day: string };

@Injectable()
export class NeighborRoomsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly rooms: RoomsService,
    private readonly news: NewsService,
    private readonly guestbooks: GuestbookService,
    private readonly friends: FriendsService,
  ) {}

  // 그 이웃의 방을 주고 오늘 방문을 남긴다. 같은 날 다시 와도 처음 온 때 그대로 한 줄이다.
  // 남긴 뒤 소식 목록에 보이지 않을 지난 방문 기록을 지운다
  async visit(userId: number, ref: RoomRef): Promise<NeighborRoom> {
    const { ownerId, nickname, day } = await this.target(userId, ref);
    const now = new Date();
    await this.dataSource.query(
      'INSERT INTO `room_visits` (`owner_id`, `day`, `visitor_id`, `visited_at`) VALUES (?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE `visited_at` = `visited_at`',
      [ownerId, day, userId, now],
    );
    await this.news.purge(now);
    const { manager } = this.dataSource;
    const [avatar, room, visit, friend] = await Promise.all([
      manager.findOneBy(UserAvatar, { userId: ownerId }),
      this.rooms.room(ownerId),
      manager.findOneBy(RoomVisit, { ownerId, day, visitorId: userId }),
      this.friends.relation(userId, ownerId),
    ]);
    // 이웃 후보는 모습이 있는 회원뿐이라, 없으면 그 사이 탈퇴했다
    if (!avatar || !visit) throw new NotFoundException({ error: 'not-found' });
    return {
      avatar: toAvatar(avatar),
      nickname,
      ...room,
      cheered: visit.cheeredAt !== null,
      friend,
    };
  }

  // 오늘 그 이웃을 응원한다. 이미 응원했으면 처음 응원한 때 그대로다
  async cheer(userId: number, ref: RoomRef): Promise<void> {
    const { ownerId, day } = await this.target(userId, ref);
    const now = new Date();
    await this.dataSource.query(
      'INSERT INTO `room_visits` (`owner_id`, `day`, `visitor_id`, `visited_at`, `cheered_at`) VALUES (?, ?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE `cheered_at` = COALESCE(`cheered_at`, ?)',
      [ownerId, day, userId, now, now, now],
    );
  }

  // 그 이웃 방의 방명록. 날은 방문과 같이 센다
  async guestbook(
    userId: number,
    ref: RoomRef,
    before?: number,
  ): Promise<NeighborGuestbookPage> {
    const { ownerId, day } = await this.target(userId, ref);
    const [page, friend] = await Promise.all([
      this.guestbooks.list(ownerId, userId, day, before),
      this.friends.relation(userId, ownerId),
    ]);
    return { ...page, friend: friend === 'friends' };
  }

  // 그 이웃 방에 글을 남긴다
  async writeGuestbook(
    userId: number,
    ref: RoomRef,
    post: GuestbookPost,
  ): Promise<GuestbookEntryView> {
    const { ownerId, day } = await this.target(userId, ref);
    return this.guestbooks.write(userId, ownerId, day, post);
  }

  // 그 이웃에게 친구 신청을 보낸다. 상대도 나에게 신청했으면 바로 친구가 된다
  async requestFriend(
    userId: number,
    ref: RoomRef,
  ): Promise<{ status: 'sent' | 'friends' }> {
    const ownerId = await this.ownerOf(userId, ref);
    if (ownerId === null) throw new NotFoundException({ error: 'not-found' });
    return this.friends.request(userId, ownerId);
  }
  // 그 이웃에게 보낸 친구 신청을 취소한다. 보낸 신청이 없으면 404다
  async cancelFriendRequest(userId: number, ref: RoomRef): Promise<void> {
    const ownerId = await this.ownerOf(userId, ref);
    if (ownerId === null) throw new NotFoundException({ error: 'not-found' });
    await this.friends.cancelTo(userId, ownerId);
  }

  // 방 주인과 그 주인의 오늘. 빈 칸, 맞는 회원이 없는 열쇠, 내 열쇠이거나 어느 쪽이든 차단한 이웃이면
  // (건물 이웃은 다음에 건물을 볼 때 빠진다) 404다
  private async target(userId: number, ref: RoomRef): Promise<Visit> {
    const { manager } = this.dataSource;
    const ownerId = await this.ownerOf(userId, ref);
    if (ownerId === null) throw new NotFoundException({ error: 'not-found' });
    const members = await manager.find(User, {
      select: { id: true, timeZone: true, dayStartHour: true, nickname: true },
      where: { id: In([userId, ownerId]) },
    });
    const owner = members.find((m) => m.id === ownerId);
    const visitor = members.find((m) => m.id === userId);
    // 방문자는 하루 시각을 고른 뒤에야 탭 화면(건물·소식·방명록)에 들어온다
    const settings = [owner, visitor].find(
      (m) => m?.timeZone != null && m.dayStartHour != null,
    );
    if (!owner || !settings?.timeZone || settings.dayStartHour === null)
      throw new NotFoundException({ error: 'not-found' });
    return {
      ownerId,
      nickname: owner.nickname,
      day: todayFor(new Date(), settings.timeZone, settings.dayStartHour),
    };
  }

  // 칸에 사는 이웃이나 열쇠가 맞는 다른 회원의 번호. 어느 쪽이든 차단했으면 null이다
  private async ownerOf(userId: number, ref: RoomRef): Promise<number | null> {
    const { manager } = this.dataSource;
    if ('slot' in ref) {
      const placement = await manager
        .createQueryBuilder(UserNeighbor, 'placement')
        .where('placement.userId = :userId', { userId })
        .andWhere('placement.slot = :slot', { slot: ref.slot })
        .andWhere(`NOT ${blockedBetween('placement.neighborId', ':userId')}`)
        .getOne();
      return placement?.neighborId ?? null;
    }
    const owner = await manager
      .createQueryBuilder(User, 'owner')
      .select('owner.id')
      .where('owner.roomKey = :roomKey', { roomKey: ref.roomKey })
      .andWhere('owner.id <> :userId', { userId })
      .andWhere(`NOT ${blockedBetween('owner.id', ':userId')}`)
      .andWhere(sameVillage('owner.id', ':userId'))
      .getOne();
    return owner?.id ?? null;
  }
}
