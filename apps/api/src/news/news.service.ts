// 방 주인이 받은 소식(그날 놀러 온 이웃 수, 받은 방명록 글 수, 응원한 이웃의 모습·닉네임)을 날마다 모으고, 본 시각을 남기고, 지난 방문 기록·방명록 글을 지운다
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import { DataSource, In } from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../neighbors/room-visit.entity.js';
import { addDays, todayFor } from '../todos/days.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';

// 소식은 방 주인의 오늘부터 이 날 수만큼(오늘 − 29일까지) 보이고, 그보다 지난 방문 기록·방명록 글은 지운다
export const NEWS_DAYS = 30;

// 응원한 이웃. 닉네임은 읽는 때의 것이고, 닉네임이 생기기 전에 응원하고 아직 짓지 않았으면 null이다.
// id는 그 응원이 담긴 방문 줄 번호로, 차단할 때 회원 번호 대신 가리킨다. roomKey로 그 이웃의 방을 연다
export type Cheerer = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
};

// 하루의 소식. visitors는 그날 놀러 온 이웃 수(응원·방명록을 남긴 이웃 포함), guestbook은 그날 받은 방명록 글 수(지운 글 빼고),
// cheers는 응원한 이웃(늦게 응원한 순)이다
export type NewsDay = {
  day: string;
  visitors: number;
  guestbook: number;
  cheers: Cheerer[];
};

// today는 방 주인의 오늘, days는 방문이 있었던 날만 최근 날부터다. 방 주인과 어느 쪽이든 차단한 회원의 방문·응원·글은 빠진다.
// latest는 가장 늦은 방문·응원 시각이고, 앱이 소식을 본 뒤 이 값으로 본 시각을 남긴다. 새 방명록 글은 「방명록」 버튼의 점으로 따로 알려서 넣지 않는다
export type News = {
  today: string;
  days: NewsDay[];
  latest: Date | null;
};

// 방 주인과 어느 쪽이든 차단한 방문자의 줄을 뺀다
const notBlockedVisit = `NOT ${blockedBetween('visit.ownerId', 'visit.visitorId')}`;

@Injectable()
export class NewsService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: number): Promise<News> {
    const today = await this.today(userId);
    if (today === null)
      throw new ConflictException({ error: 'day-settings-required' });
    const oldest = addDays(today, -(NEWS_DAYS - 1));
    const { manager } = this.dataSource;
    const [days, entries, cheers] = await Promise.all([
      manager
        .createQueryBuilder(RoomVisit, 'visit')
        .select("DATE_FORMAT(visit.day, '%Y-%m-%d')", 'day')
        .addSelect('COUNT(*)', 'visitors')
        // 응원 시각은 그 줄의 처음 온 시각보다 늦다
        .addSelect('MAX(COALESCE(visit.cheeredAt, visit.visitedAt))', 'latest')
        .where('visit.ownerId = :userId', { userId })
        .andWhere('visit.day >= :oldest', { oldest })
        .andWhere(notBlockedVisit)
        .groupBy('visit.day')
        .orderBy('visit.day', 'DESC')
        // MySQL 드라이버는 COUNT 결과(BIGINT)를 글자로 준다
        .getRawMany<{ day: string; visitors: string; latest: Date }>(),
      // 글을 쓰면 그날 방문 줄도 남아서, 글이 있는 날은 위 날 목록에 들어 있다
      manager
        .createQueryBuilder(GuestbookEntry, 'entry')
        .select("DATE_FORMAT(entry.day, '%Y-%m-%d')", 'day')
        .addSelect('COUNT(*)', 'entries')
        .where('entry.ownerId = :userId', { userId })
        .andWhere('entry.day >= :oldest', { oldest })
        .andWhere('entry.body IS NOT NULL')
        .andWhere(`NOT ${blockedBetween('entry.ownerId', 'entry.writerId')}`)
        .groupBy('entry.day')
        .getRawMany<{ day: string; entries: string }>(),
      manager
        .createQueryBuilder(RoomVisit, 'visit')
        .select("DATE_FORMAT(visit.day, '%Y-%m-%d')", 'day')
        .addSelect('visit.id', 'id')
        .addSelect('visit.visitorId', 'visitorId')
        .where('visit.ownerId = :userId', { userId })
        .andWhere('visit.day >= :oldest', { oldest })
        .andWhere('visit.cheeredAt IS NOT NULL')
        .andWhere(notBlockedVisit)
        .orderBy('visit.cheeredAt', 'DESC')
        .getRawMany<{ day: string; id: number; visitorId: number }>(),
    ]);
    const ids = [...new Set(cheers.map((c) => c.visitorId))];
    const [avatarRows, members] =
      ids.length === 0
        ? [[], []]
        : await Promise.all([
            manager.findBy(UserAvatar, { userId: In(ids) }),
            manager.find(User, {
              select: { id: true, nickname: true, roomKey: true },
              where: { id: In(ids) },
            }),
          ]);
    const avatars = new Map(
      avatarRows.map((row) => [row.userId, toAvatar(row)]),
    );
    const cheerers = new Map(members.map((m) => [m.id, m]));
    const counts = new Map(entries.map((e) => [e.day, Number(e.entries)]));
    return {
      today,
      days: days.map(({ day, visitors }) => ({
        day,
        visitors: Number(visitors),
        guestbook: counts.get(day) ?? 0,
        // 이웃 방을 여는 회원은 모습이 있다. 그 사이 탈퇴했으면 그 줄도 지워졌다
        cheers: cheers.flatMap((c) => {
          const avatar = c.day === day ? avatars.get(c.visitorId) : undefined;
          const cheerer = cheerers.get(c.visitorId);
          return avatar && cheerer
            ? [
                {
                  id: c.id,
                  avatar,
                  nickname: cheerer.nickname,
                  roomKey: cheerer.roomKey,
                },
              ]
            : [];
        }),
      })),
      latest: days.reduce<Date | null>(
        (max, { latest }) => (max && max >= latest ? max : latest),
        null,
      ),
    };
  }

  // 소식 화면에서 본 가장 늦은 소식 시각을 남긴다. 지금보다 늦은 값은 지금으로 줄이고, 이미 남긴 값보다 이르면 그대로 둔다
  async markSeen(userId: number, latest: Date): Promise<void> {
    const now = new Date();
    const seen = latest > now ? now : latest;
    await this.dataSource.query(
      'UPDATE `users` SET `news_seen_at` = GREATEST(COALESCE(`news_seen_at`, ?), ?) WHERE `id` = ?',
      [seen, seen, userId],
    );
  }

  // 본 적 없는 방문·응원이 있는지. 하루 시각을 아직 고르지 않은 회원은 소식 화면을 열 수 없어 없다고 본다
  async hasUnseen(userId: number): Promise<boolean> {
    const user = await this.dataSource.manager.findOne(User, {
      select: {
        id: true,
        timeZone: true,
        dayStartHour: true,
        newsSeenAt: true,
      },
      where: { id: userId },
    });
    if (!user?.timeZone || user.dayStartHour === null) return false;
    const today = todayFor(new Date(), user.timeZone, user.dayStartHour);
    const oldest = addDays(today, -(NEWS_DAYS - 1));
    const visits = this.dataSource.manager
      .createQueryBuilder(RoomVisit, 'visit')
      .where('visit.ownerId = :userId', { userId })
      .andWhere('visit.day >= :oldest', { oldest })
      .andWhere(notBlockedVisit);
    if (user.newsSeenAt)
      visits.andWhere('(visit.visitedAt > :seen OR visit.cheeredAt > :seen)', {
        seen: user.newsSeenAt,
      });
    return visits.getExists();
  }

  // 누구의 소식 목록에도 보이지 않는 지난 방문 기록·방명록 글을 지운다. 범위 삭제가 방문·글 기록과 잠금을 다투지 않게 트랜잭션 밖에서 부른다.
  // 회원의 오늘은 UTC 날짜보다 하루까지 늦어서(UTC−12 시간대, 하루 시각은 6시까지), 가장 오래 보이는 날은 UTC 날짜 − 30일이다
  async purge(now: Date): Promise<void> {
    const oldest = addDays(now.toISOString().slice(0, 10), -NEWS_DAYS);
    await Promise.all(
      [RoomVisit, GuestbookEntry].map((table) =>
        this.dataSource.manager
          .createQueryBuilder()
          .delete()
          .from(table)
          .where('day < :oldest', { oldest })
          .execute(),
      ),
    );
  }

  // 회원의 오늘. 하루 시각을 아직 고르지 않았으면 null이다
  private async today(userId: number): Promise<string | null> {
    const user = await this.dataSource.manager.findOneBy(User, { id: userId });
    // 세션 검사 뒤 계정이 지워진 요청
    if (!user) throw new UnauthorizedException({ error: 'unauthenticated' });
    if (user.timeZone === null || user.dayStartHour === null) return null;
    return todayFor(new Date(), user.timeZone, user.dayStartHour);
  }
}
