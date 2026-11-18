// 이웃 방 방명록 글을 나눠 보여 주고, 쓰고(이용 규칙 동의와 쓰기 횟수를 검사한다), 지우고, 방 주인이 본 적 없는 글이 있는지 센다
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Avatar } from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
import { DataSource, type EntityManager, In } from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
import { isDeadlock } from '../common/mysql-errors.js';
import { Friendship } from '../friends/friendship.entity.js';
import { NEWS_DAYS, NewsService } from '../news/news.service.js';
import { addDays, todayFor } from '../todos/days.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { UserRuleAgreement } from '../users/user-rule-agreement.entity.js';
import { User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';
import type { GuestbookPost } from './guestbook-body.js';
import { GuestbookEntry } from './guestbook-entry.entity.js';

// 한 번에 주는 글 수. 더 있으면 more가 true이고, 앱은 마지막 글 번호를 before로 넘겨 다음 글을 받는다
export const GUESTBOOK_PAGE_SIZE = 50;

// 한 회원이 모든 방을 합쳐 쓸 수 있는 글 수. 지운 글도 센다(지운 만큼 다시 쓰지 못하게)
export const GUESTBOOK_MINUTE_LIMIT = 3;
export const GUESTBOOK_DAILY_LIMIT = 50;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// 글 한 줄. 쓴 사람의 모습·닉네임(읽는 때의 것)·방 열쇠(그 사람 방을 연다)와, 비밀글인지(secret), 보는 사람이 쓴 글인지(mine)다.
// 비밀글의 글(body)은 방 주인과 쓴 사람에게만 주고 다른 사람에게는 null이다. 쓴 사람의 회원 번호는 주지 않는다
export type GuestbookEntryView = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  body: string | null;
  secret: boolean;
  createdAt: Date;
  mine: boolean;
};

// 늦게 쓴 글부터다
export type GuestbookPage = { entries: GuestbookEntryView[]; more: boolean };

@Injectable()
export class GuestbookService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly news: NewsService,
  ) {}

  // 방 주인의 오늘부터 30일 동안 받은 글(지운 글 빼고). 소식 목록과 같은 날들이다.
  // 방 주인과 어느 쪽이든 차단한 회원의 글은 주인과 손님 모두에게 보이지 않는다(다른 방에 쓴 글은 그대로다)
  async list(
    ownerId: number,
    viewerId: number,
    today: string,
    before?: number,
  ): Promise<GuestbookPage> {
    const { manager } = this.dataSource;
    const query = this.received(manager, ownerId, today);
    if (before !== undefined) query.andWhere('entry.id < :before', { before });
    const rows = await query
      .orderBy('entry.id', 'DESC')
      .limit(GUESTBOOK_PAGE_SIZE + 1)
      .getMany();
    return {
      entries: await this.views(
        manager,
        rows.slice(0, GUESTBOOK_PAGE_SIZE),
        viewerId,
      ),
      more: rows.length > GUESTBOOK_PAGE_SIZE,
    };
  }

  // 내 방의 글. 하루 시각을 아직 고르지 않았으면 소식 목록처럼 409다
  async mine(userId: number, before?: number): Promise<GuestbookPage> {
    const user = await this.dataSource.manager.findOneBy(User, { id: userId });
    // 세션 검사 뒤 계정이 지워진 요청
    if (!user) throw new UnauthorizedException({ error: 'unauthenticated' });
    if (user.timeZone === null || user.dayStartHour === null)
      throw new ConflictException({ error: 'day-settings-required' });
    const today = todayFor(new Date(), user.timeZone, user.dayStartHour);
    return this.list(userId, userId, today, before);
  }

  // 내 방명록에서 본 가장 늦은 글의 쓴 시각을 남긴다. 지금보다 늦은 값은 지금으로 줄이고, 이미 남긴 값보다 이르면 그대로 둔다
  async markSeen(userId: number, latest: Date): Promise<void> {
    const now = new Date();
    const seen = latest > now ? now : latest;
    await this.dataSource.query(
      'UPDATE `users` SET `guestbook_seen_at` = GREATEST(COALESCE(`guestbook_seen_at`, ?), ?) WHERE `id` = ?',
      [seen, seen, userId],
    );
  }

  // 내 방명록에 본 적 없는 글(지운 글 빼고, 목록과 같은 30일)이 있는지. 하루 시각을 아직 고르지 않은 회원은 내 방명록을 열 수 없어 없다고 본다
  async hasUnseen(userId: number): Promise<boolean> {
    const user = await this.dataSource.manager.findOne(User, {
      select: {
        id: true,
        timeZone: true,
        dayStartHour: true,
        guestbookSeenAt: true,
      },
      where: { id: userId },
    });
    if (!user?.timeZone || user.dayStartHour === null) return false;
    const today = todayFor(new Date(), user.timeZone, user.dayStartHour);
    const entries = this.received(this.dataSource.manager, userId, today);
    if (user.guestbookSeenAt)
      entries.andWhere('entry.createdAt > :seen', {
        seen: user.guestbookSeenAt,
      });
    return entries.getExists();
  }

  // 방 주인의 그날(day)로 글을 남긴다. 지금 판의 이용 규칙에 동의하지 않았으면 409 rules-required, 친구가 아닌 방에
  // 비밀글을 쓰면 409 not-friends, 쓰기 횟수(비밀글도 센다)를 넘으면 429다.
  // 응원처럼 그날 방문 줄도 남겨 쓴 날이 소식 목록에 잡히게 하고, 남긴 뒤 지난 줄을 지운다
  async write(
    writerId: number,
    ownerId: number,
    day: string,
    { body, secret }: GuestbookPost,
  ): Promise<GuestbookEntryView> {
    const now = new Date();
    const entry = await this.transaction(writerId, async (manager) => {
      const agreed = await manager.existsBy(UserRuleAgreement, {
        userId: writerId,
        version: RULES_VERSION,
      });
      if (!agreed) throw new ConflictException({ error: 'rules-required' });
      if (
        secret &&
        !(await manager.existsBy(Friendship, {
          userId: writerId,
          friendId: ownerId,
        }))
      )
        throw new ConflictException({ error: 'not-friends' });
      const counts = await manager
        .createQueryBuilder(GuestbookEntry, 'entry')
        .select('COUNT(*)', 'daily')
        .addSelect('COALESCE(SUM(entry.createdAt > :minuteAgo), 0)', 'minute')
        .where('entry.writerId = :writerId', { writerId })
        .andWhere('entry.createdAt > :dayAgo', {
          dayAgo: new Date(now.getTime() - DAY_MS),
        })
        .setParameter('minuteAgo', new Date(now.getTime() - MINUTE_MS))
        // MySQL 드라이버는 COUNT·SUM 결과를 글자로 준다
        .getRawOne<{ daily: string; minute: string }>();
      // 하루 한도에 걸렸으면 1분을 기다려도 쓸 수 없어서 먼저 본다
      if (Number(counts?.daily) >= GUESTBOOK_DAILY_LIMIT)
        throw new HttpException(
          { error: 'daily-limit' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      if (Number(counts?.minute) >= GUESTBOOK_MINUTE_LIMIT)
        throw new HttpException(
          { error: 'too-fast' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      await manager.query(
        'INSERT INTO `room_visits` (`owner_id`, `day`, `visitor_id`, `visited_at`) VALUES (?, ?, ?, ?) ' +
          'ON DUPLICATE KEY UPDATE `visited_at` = `visited_at`',
        [ownerId, day, writerId, now],
      );
      return manager.save(
        manager.create(GuestbookEntry, {
          ownerId,
          writerId,
          day,
          body,
          secret,
          createdAt: now,
        }),
      );
    });
    await this.news.purge(now);
    const [view] = await this.views(this.dataSource.manager, [entry], writerId);
    // 이웃 방을 여는 회원은 모습이 있다. 없으면 그 사이 탈퇴했다
    if (!view) throw new UnauthorizedException({ error: 'unauthenticated' });
    return view;
  }

  // 쓴 사람은 자기 글을, 방 주인은 자기 방의 모든 글을 지운다. 줄은 요청 제한을 세려고 글 없이 남긴다.
  // 지울 수 없는 글(없는 글, 이미 지운 글, 남의 방에 남이 쓴 글)은 있는지 알리지 않게 모두 404다
  async remove(userId: number, id: number): Promise<void> {
    const { affected } = await this.dataSource.manager
      .createQueryBuilder()
      .update(GuestbookEntry)
      .set({ body: null })
      .where('id = :id', { id })
      .andWhere('body IS NOT NULL')
      .andWhere('(owner_id = :userId OR writer_id = :userId)', { userId })
      .execute();
    if (!affected) throw new NotFoundException({ error: 'not-found' });
  }

  // 방 주인이 오늘부터 30일 동안 받은 글 가운데 지우지 않았고, 주인과 어느 쪽이든 차단한 회원이 쓰지 않은 글.
  // 목록과 새 글 표시가 같이 쓴다(소식의 글 수도 같은 조건이다)
  private received(manager: EntityManager, ownerId: number, today: string) {
    return manager
      .createQueryBuilder(GuestbookEntry, 'entry')
      .where('entry.ownerId = :ownerId', { ownerId })
      .andWhere('entry.day >= :oldest', {
        oldest: addDays(today, -(NEWS_DAYS - 1)),
      })
      .andWhere('entry.body IS NOT NULL')
      .andWhere(`NOT ${blockedBetween('entry.ownerId', 'entry.writerId')}`);
  }

  // 쓴 사람의 모습과 지금 닉네임·방 열쇠를 붙인다. 모습이 없는 줄(그 사이 탈퇴해 곧 지워질 줄)은 뺀다.
  // 비밀글은 보는 사람이 방 주인이나 쓴 사람이 아니면 글을 빼고 준다
  private async views(
    manager: EntityManager,
    rows: GuestbookEntry[],
    viewerId: number,
  ): Promise<GuestbookEntryView[]> {
    const ids = [...new Set(rows.map((row) => row.writerId))];
    if (ids.length === 0) return [];
    const [avatarRows, members] = await Promise.all([
      manager.findBy(UserAvatar, { userId: In(ids) }),
      manager.find(User, {
        select: { id: true, nickname: true, roomKey: true },
        where: { id: In(ids) },
      }),
    ]);
    const avatars = new Map(
      avatarRows.map((row) => [row.userId, toAvatar(row)]),
    );
    const writers = new Map(members.map((m) => [m.id, m]));
    return rows.flatMap((row) => {
      const avatar = avatars.get(row.writerId);
      const writer = writers.get(row.writerId);
      const shown =
        !row.secret || viewerId === row.ownerId || viewerId === row.writerId;
      return avatar && writer && row.body !== null
        ? [
            {
              id: row.id,
              avatar,
              nickname: writer.nickname,
              roomKey: writer.roomKey,
              body: shown ? row.body : null,
              secret: row.secret,
              createdAt: row.createdAt,
              mine: row.writerId === viewerId,
            },
          ]
        : [];
    });
  }

  // 쓰는 요청은 쓴 사람의 회원 행을 쓰기 잠금으로 읽어 한 회원의 요청끼리 차례로 돈다(READ COMMITTED라 잠금을 얻은 뒤
  // 세는 글에 먼저 끝난 요청의 글이 들어간다). 방 주인이 같은 때 자기 회원 행을 잠그고 내 회원 행을 외래 키로 가리키면
  // (나를 이웃으로 넣기, 내 방에 방명록 쓰기) 두 외래 키 검사의 공유 잠금이 엇갈려 교착이 날 수 있어서, 그때는 처음부터 한 번 다시 한다
  private async transaction<T>(
    userId: number,
    work: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    const run = () =>
      this.dataSource.transaction('READ COMMITTED', async (manager) => {
        const user = await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        // 세션 검사 뒤 계정이 지워진 요청
        if (!user)
          throw new UnauthorizedException({ error: 'unauthenticated' });
        return work(manager);
      });
    try {
      return await run();
    } catch (error) {
      if (!isDeadlock(error)) throw error;
      return run();
    }
  }
}
