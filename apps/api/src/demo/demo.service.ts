// 웹 체험판의 「체험해 보기」로 방문자만의 체험 마을(저마다 꾸민 방의 시연 이웃과 미리 채운 기록)과 방문자 세션을 만들고, 지난 마을을 지운다
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, type EntityManager, LessThanOrEqual } from 'typeorm';
import type { Env } from '../config/env.js';
import { Friendship } from '../friends/friendship.entity.js';
import { FriendRequest } from '../friends/friend-request.entity.js';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../neighbors/room-visit.entity.js';
import { UserRoomStyle } from '../rooms/user-room-style.entity.js';
import { addDays, todayFor } from '../todos/days.js';
import { TodoCompletion } from '../todos/todo-completion.entity.js';
import { Todo } from '../todos/todo.entity.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { UserSessionsService } from '../users/user-sessions.service.js';
import { newHandle, newRoomKey, User } from '../users/user.entity.js';
import { DEMO_VILLAGE_MS, DemoVillage } from './demo-village.entity.js';
import { type PlannedTodo, planVillage } from './village-plan.js';

// 한꺼번에 두는 마을 수. 마을 하나는 몇백 줄이라 가득 차도 140만 줄 안쪽이다.
// 차면 가장 오래된 마을부터 지우고 만들어서, 누가 마을을 잔뜩 만들어도 「체험해 보기」가 막히지 않는다(대신 오래된 마을이 7일보다 일찍 지워진다)
export const DEMO_VILLAGE_LIMIT = 1_400;

@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly sessions: UserSessionsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // 새 마을과 방문자 세션을 만들고 토큰을 준다. timeZone은 방문자 기기의 시간대로, 미리 채우는 날짜의 기준이다.
  // 방문자는 모습·닉네임·하루 시각이 없어 앱이 가입 단계를 밟는다
  async start(timeZone: string): Promise<string> {
    if (!this.config.get('DEMO_ENABLED', { infer: true }))
      throw new NotFoundException({ error: 'not-found' });
    const now = new Date();
    await this.makeRoom();
    const { villageId, token } = await this.dataSource.transaction((manager) =>
      this.build(manager, now, timeZone),
    );
    this.logger.log(`체험 마을(${villageId})`);
    return token;
  }

  // 만든 지 7일 지난 마을을 지운다. 회원과 회원에 딸린 표가 외래 키로 같이 지워진다. 한 시간마다 도는 정리가 부른다
  async purge(now: Date): Promise<void> {
    await this.dataSource.manager
      .createQueryBuilder()
      .delete()
      .from(DemoVillage)
      .where('created_at <= :before', {
        before: new Date(now.getTime() - DEMO_VILLAGE_MS),
      })
      .execute();
  }

  // 마을이 상한만큼 있으면 새 마을 하나가 들어갈 자리만 남기고 가장 오래된 마을부터 지운다(번호 순이 만든 순이다)
  private async makeRoom(): Promise<void> {
    const { manager } = this.dataSource;
    const [edge] = await manager.find(DemoVillage, {
      select: { id: true },
      order: { id: 'DESC' },
      skip: DEMO_VILLAGE_LIMIT - 1,
      take: 1,
    });
    if (!edge) return;
    await manager.delete(DemoVillage, { id: LessThanOrEqual(edge.id) });
    this.logger.warn(`체험 마을이 가득 차 ${edge.id}번까지 지웠다`);
  }

  private async build(
    manager: EntityManager,
    now: Date,
    timeZone: string,
  ): Promise<{ villageId: number; token: string }> {
    const today = todayFor(now, timeZone, 0);
    const plan = planVillage(today, Math.random);
    // 그날 지금과 같은 시각에서 minutes분 앞. 오늘 기록이 지금보다 늦지 않게 오늘 것은 분을 뺀다
    const at = (day: string, minutes = 0) =>
      new Date(
        now.getTime() +
          (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) -
          minutes * 60_000,
      );
    const yesterday = addDays(today, -1);

    const village = await manager.insert(DemoVillage, { createdAt: now });
    const villageId = village.identifiers[0].id as number;

    // 시연 이웃. 여러 줄을 한 번에 넣은 뒤 핸들로 번호를 찾는다(동시에 들어온 다른 가입과 번호가 섞여도 맞게)
    const handles = plan.bots.map(() => newHandle());
    await manager.insert(
      User,
      plan.bots.map((bot, i) => ({
        createdAt: at(bot.joined),
        // 체험 회원은 만 14세 확인을 받지 않는다. 칸을 비울 수 없어 가입한 때를 넣는다
        ageConfirmedAt: at(bot.joined),
        lastLoginAt: at(yesterday),
        lastCompletedAt: at(yesterday),
        dayStartHour: 0,
        timeZone,
        nickname: bot.nickname,
        roomKey: newRoomKey(),
        handle: handles[i],
        villageId,
      })),
    );
    const rows = await manager.find(User, {
      select: { id: true, handle: true },
      where: { villageId },
    });
    const idOf = new Map(rows.map((row) => [row.handle, row.id]));
    const botIds = handles.map((handle) => idOf.get(handle) as number);
    await manager.insert(
      UserAvatar,
      plan.bots.map((bot, i) => ({
        userId: botIds[i],
        ...bot.avatar,
        createdAt: at(bot.joined),
        updatedAt: at(bot.joined),
      })),
    );
    await manager.insert(
      UserRoomStyle,
      plan.bots.map((bot, i) => ({
        userId: botIds[i],
        ...bot.style,
        createdAt: at(bot.joined),
        updatedAt: at(bot.joined),
      })),
    );

    // 방문자. 모습·닉네임·하루 시각은 앱의 가입 단계에서 고른다
    const visitor = await manager.insert(User, {
      createdAt: now,
      ageConfirmedAt: now,
      lastLoginAt: now,
      lastCompletedAt: at(yesterday),
      roomKey: newRoomKey(),
      handle: newHandle(),
      villageId,
    });
    const visitorId = visitor.identifiers[0].id as number;

    const completions: Partial<TodoCompletion>[] = [];
    const addTodo = async (userId: number, todo: PlannedTodo) => {
      const { identifiers } = await manager.insert(Todo, {
        userId,
        title: todo.title,
        date: todo.date,
        weekdays: todo.weekdays,
        itemKind: todo.itemKind,
        itemSlot: todo.itemSlot,
        createdAt: at(todo.date, 1),
        updatedAt: at(todo.date, 1),
      });
      const todoId = identifiers[0].id as number;
      // 미리 채운 기록은 모두 그날 체크로 넣는다(별·물건 자라기를 받는다). 체크한 때는 하루가 바뀐 지 30분 안이면
      // 전날 시각이 되지만, 별과 자란 날은 그날 체크를 끝낸 날로 세서 달라지지 않는다
      for (const date of todo.completions)
        completions.push({
          todoId,
          date,
          completedAt: at(date, 30),
          sameDay: true,
        });
    };
    for (const [i, bot] of plan.bots.entries())
      for (const todo of bot.todos) await addTodo(botIds[i], todo);
    for (const todo of plan.visitorTodos) await addTodo(visitorId, todo);
    await manager.insert(TodoCompletion, completions);

    await manager.insert(
      RoomVisit,
      plan.visits.map((visit, i) => ({
        ownerId: visitorId,
        day: visit.day,
        visitorId: botIds[visit.bot],
        visitedAt: at(visit.day, 60 + i * 7),
        cheeredAt: visit.cheered ? at(visit.day, 59 + i * 7) : null,
      })),
    );
    await manager.insert(
      GuestbookEntry,
      plan.guestbook.map((entry, i) => ({
        ownerId: entry.owner === 'visitor' ? visitorId : botIds[entry.owner],
        writerId: botIds[entry.writer],
        day: entry.day,
        body: entry.body,
        secret: entry.secret,
        createdAt: at(entry.day, 40 + i * 5),
      })),
    );

    // 친구는 서로 한 줄씩. 방문자가 보낸 신청이 아니라서 받아 준 친구 소식(accepted)은 켜지 않는다
    const friendId = botIds[plan.friend];
    await manager.insert(Friendship, [
      {
        userId: visitorId,
        friendId,
        createdAt: at(addDays(today, -3)),
        accepted: false,
      },
      {
        userId: friendId,
        friendId: visitorId,
        createdAt: at(addDays(today, -3)),
        accepted: false,
      },
    ]);
    await manager.insert(FriendRequest, {
      requesterId: botIds[plan.requester],
      recipientId: visitorId,
      requestedAt: at(today, 20),
    });

    return {
      villageId,
      token: await this.sessions.create(visitorId, now, manager),
    };
  }
}
