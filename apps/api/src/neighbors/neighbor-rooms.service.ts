// 「이웃」 탭 건물의 칸 번호로 이웃 방을 구경하고(방문을 기록한다) 응원하고 방명록을 보고 쓴다
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import { DataSource, In } from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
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

// 이웃 방. 주인의 모습·닉네임·유리병의 별 수·놓인 물건과, 오늘(방 주인의 하루) 내가 응원했는지다.
// 닉네임은 닉네임이 생기기 전에 건물에 들어온 이웃이 아직 짓지 않았으면 null이다. 주인의 회원 번호와 펫 이름은 주지 않는다
export type NeighborRoom = Room & {
  avatar: Avatar;
  nickname: string | null;
  cheered: boolean;
};

type Visit = { ownerId: number; nickname: string | null; day: string };

@Injectable()
export class NeighborRoomsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly rooms: RoomsService,
    private readonly news: NewsService,
    private readonly guestbooks: GuestbookService,
  ) {}

  // 그 칸 이웃의 방을 주고 오늘 방문을 남긴다. 같은 날 다시 와도 처음 온 때 그대로 한 줄이다.
  // 남긴 뒤 소식 목록에 보이지 않을 지난 방문 기록을 지운다
  async visit(userId: number, slot: number): Promise<NeighborRoom> {
    const { ownerId, nickname, day } = await this.target(userId, slot);
    const now = new Date();
    await this.dataSource.query(
      'INSERT INTO `room_visits` (`owner_id`, `day`, `visitor_id`, `visited_at`) VALUES (?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE `visited_at` = `visited_at`',
      [ownerId, day, userId, now],
    );
    await this.news.purge(now);
    const { manager } = this.dataSource;
    const [avatar, room, visit] = await Promise.all([
      manager.findOneBy(UserAvatar, { userId: ownerId }),
      this.rooms.room(ownerId),
      manager.findOneBy(RoomVisit, { ownerId, day, visitorId: userId }),
    ]);
    // 이웃 후보는 모습이 있는 회원뿐이라, 없으면 그 사이 탈퇴했다
    if (!avatar || !visit) throw new NotFoundException({ error: 'not-found' });
    return {
      avatar: toAvatar(avatar),
      nickname,
      ...room,
      cheered: visit.cheeredAt !== null,
    };
  }

  // 오늘 그 칸 이웃을 응원한다. 이미 응원했으면 처음 응원한 때 그대로다
  async cheer(userId: number, slot: number): Promise<void> {
    const { ownerId, day } = await this.target(userId, slot);
    const now = new Date();
    await this.dataSource.query(
      'INSERT INTO `room_visits` (`owner_id`, `day`, `visitor_id`, `visited_at`, `cheered_at`) VALUES (?, ?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE `cheered_at` = COALESCE(`cheered_at`, ?)',
      [ownerId, day, userId, now, now, now],
    );
  }

  // 그 칸 이웃 방의 방명록. 날은 방문과 같이 센다
  async guestbook(
    userId: number,
    slot: number,
    before?: number,
  ): Promise<GuestbookPage> {
    const { ownerId, day } = await this.target(userId, slot);
    return this.guestbooks.list(ownerId, userId, day, before);
  }

  // 그 칸 이웃 방에 글을 남긴다
  async writeGuestbook(
    userId: number,
    slot: number,
    body: string,
  ): Promise<GuestbookEntryView> {
    const { ownerId, day } = await this.target(userId, slot);
    return this.guestbooks.write(userId, ownerId, day, body);
  }

  // 칸에 사는 이웃과 그 이웃의 오늘. 빈 칸이거나 어느 쪽이든 차단한 이웃이면(다음에 건물을 볼 때 빠진다) 404다
  private async target(userId: number, slot: number): Promise<Visit> {
    const { manager } = this.dataSource;
    const placement = await manager
      .createQueryBuilder(UserNeighbor, 'placement')
      .where('placement.userId = :userId', { userId })
      .andWhere('placement.slot = :slot', { slot })
      .andWhere(`NOT ${blockedBetween('placement.neighborId', ':userId')}`)
      .getOne();
    if (!placement) throw new NotFoundException({ error: 'not-found' });
    const ownerId = placement.neighborId;
    const members = await manager.find(User, {
      select: { id: true, timeZone: true, dayStartHour: true, nickname: true },
      where: { id: In([userId, ownerId]) },
    });
    const owner = members.find((m) => m.id === ownerId);
    const visitor = members.find((m) => m.id === userId);
    // 방문자는 하루 시각을 고른 뒤에 「이웃」 탭을 연다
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
}
