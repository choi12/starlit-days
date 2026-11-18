// 회원의 「이웃」 탭 건물: 이웃을 무작위로 고르고, 탈퇴·쉬는·차단한 이웃 칸을 바꾸고, 창문마다 오늘 불이 켜졌는지 센다
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { BUILDING_NEIGHBORS } from '@starlit-days/pixel-art';
import { Brackets, DataSource, type EntityManager, In } from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
import { isDeadlock } from '../common/mysql-errors.js';
import { todayFor } from '../todos/days.js';
import { TodoCompletion } from '../todos/todo-completion.entity.js';
import { Todo } from '../todos/todo.entity.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { User } from '../users/user.entity.js';
import { UserNeighbor } from './user-neighbor.entity.js';

// 이 기간 안에 할 일을 끝냈거나(회원의 마지막으로 끝낸 시각) 가입한 회원이 이웃 후보다. 이웃이 이 기간을 넘기면 쉬는 이웃이라 바꾼다
const ACTIVE_MS = 14 * 24 * 60 * 60_000;

// 창문 하나. lit은 그 회원의 오늘(그 회원의 시간대·하루 시각으로 센 날) 날짜로 끝낸 할 일이 있는지다
export type BuildingWindow = { lit: boolean };

// neighbors는 칸 번호 순서의 이웃 창문이고 null은 빈 방이다. 이웃의 회원 번호는 주지 않는다
export type Building = {
  mine: BuildingWindow;
  neighbors: (BuildingWindow | null)[];
};

type Placement = { slot: number; neighborId: number };

@Injectable()
export class NeighborsService {
  constructor(private readonly dataSource: DataSource) {}

  // 처음 보면 이웃을 고르고, 그 뒤로는 탈퇴한 이웃의 빈 칸과 쉬는 이웃 칸만 지금 이웃이 아닌 후보로 채운다
  // (남은 이웃은 그 칸에 그대로 있다). 바꿀 것이 없으면 잠그지 않고 읽기만 한다
  async building(userId: number): Promise<Building> {
    const now = new Date();
    const { manager } = this.dataSource;
    let placements = await this.placements(manager, userId);
    if (await this.needsFill(manager, userId, placements, now)) {
      placements = await this.transaction(userId, async (locked) =>
        this.fill(locked, userId, await this.placements(locked, userId), now),
      );
    }
    return this.lights(userId, placements, now);
  }

  // 새로고침. 지금 이웃을 빼고 무작위로 다시 고르고, 후보가 모자라면 지금 이웃 가운데 쉬지 않는 이웃을 다시 넣는다
  async refresh(userId: number): Promise<Building> {
    const now = new Date();
    const placements = await this.transaction(userId, async (manager) => {
      const current = (await this.placements(manager, userId)).map(
        (p) => p.neighborId,
      );
      const fresh = await this.pick(manager, userId, now, {
        exclude: current,
        limit: BUILDING_NEIGHBORS,
      });
      const again = await this.pick(manager, userId, now, {
        among: current,
        limit: BUILDING_NEIGHBORS - fresh.length,
      });
      const next = [...fresh, ...again].map((neighborId, slot) => ({
        slot,
        neighborId,
      }));
      await manager.delete(UserNeighbor, { userId });
      await this.insert(manager, userId, next, now);
      return next;
    });
    return this.lights(userId, placements, now);
  }

  private placements(
    manager: EntityManager,
    userId: number,
  ): Promise<Placement[]> {
    return manager.find(UserNeighbor, {
      select: { slot: true, neighborId: true },
      where: { userId },
      order: { slot: 'ASC' },
    });
  }

  // 쉬는 이웃이 있거나, 빈 칸이 있고 채울 후보가 있는지
  private async needsFill(
    manager: EntityManager,
    userId: number,
    placements: Placement[],
    now: Date,
  ): Promise<boolean> {
    const ids = placements.map((p) => p.neighborId);
    const active = await this.pick(manager, userId, now, {
      among: ids,
      limit: ids.length,
    });
    if (active.length < ids.length) return true;
    if (ids.length === BUILDING_NEIGHBORS) return false;
    const more = await this.pick(manager, userId, now, {
      exclude: ids,
      limit: 1,
    });
    return more.length > 0;
  }

  // 쉬는 이웃 칸을 비우고, 빈 칸을 앞에서부터 새 후보로 채운다
  private async fill(
    manager: EntityManager,
    userId: number,
    current: Placement[],
    now: Date,
  ): Promise<Placement[]> {
    const active = new Set(
      await this.pick(manager, userId, now, {
        among: current.map((p) => p.neighborId),
        limit: current.length,
      }),
    );
    const resting = current.filter((p) => !active.has(p.neighborId));
    if (resting.length > 0) {
      await manager.delete(UserNeighbor, {
        userId,
        slot: In(resting.map((p) => p.slot)),
      });
    }
    const kept = current.filter((p) => active.has(p.neighborId));
    const taken = new Set(kept.map((p) => p.slot));
    const free = Array.from(
      { length: BUILDING_NEIGHBORS },
      (_, slot) => slot,
    ).filter((slot) => !taken.has(slot));
    // 쉬는 이웃은 후보가 아니라서 다시 뽑히지 않는다
    const picked = await this.pick(manager, userId, now, {
      exclude: kept.map((p) => p.neighborId),
      limit: free.length,
    });
    const added = picked.map((neighborId, i) => ({
      slot: free[i],
      neighborId,
    }));
    await this.insert(manager, userId, added, now);
    return [...kept, ...added].sort((a, b) => a.slot - b.slot);
  }

  private async insert(
    manager: EntityManager,
    userId: number,
    placements: Placement[],
    now: Date,
  ): Promise<void> {
    if (placements.length === 0) return;
    await manager.insert(
      UserNeighbor,
      placements.map((p) => ({ userId, ...p, createdAt: now })),
    );
  }

  // 나를 뺀 이웃 후보(모습과 닉네임이 있고, ACTIVE_MS 안에 할 일을 끝냈거나 가입한 회원)를 무작위로 limit명까지.
  // 어느 쪽이든 차단한 회원은 후보가 아니라서, 지금 이웃이면 쉬는 이웃처럼 빠진다.
  // among을 주면 그 회원들 가운데서만, exclude를 주면 그 회원들을 빼고 고른다
  private async pick(
    manager: EntityManager,
    userId: number,
    now: Date,
    {
      among,
      exclude = [],
      limit,
    }: { among?: number[]; exclude?: number[]; limit: number },
  ): Promise<number[]> {
    if (limit <= 0 || among?.length === 0) return [];
    const since = new Date(now.getTime() - ACTIVE_MS);
    const query = manager
      .createQueryBuilder(UserAvatar, 'avatar')
      .innerJoin(User, 'user', 'user.id = avatar.userId')
      .select('avatar.userId', 'id')
      .where('avatar.userId <> :userId', { userId })
      .andWhere('user.nickname IS NOT NULL')
      .andWhere(`NOT ${blockedBetween('avatar.userId', ':userId')}`)
      .andWhere(
        new Brackets((active) =>
          active
            .where('user.createdAt >= :since', { since })
            .orWhere('user.lastCompletedAt >= :since'),
        ),
      );
    if (among) query.andWhere('avatar.userId IN (:...among)', { among });
    if (exclude.length > 0) {
      query.andWhere('avatar.userId NOT IN (:...exclude)', { exclude });
    }
    const rows = await query
      .orderBy('RAND()')
      .limit(limit)
      .getRawMany<{ id: number }>();
    return rows.map(({ id }) => id);
  }

  // 나와 이웃마다 그 회원의 오늘 날짜로 끝낸 기록이 있으면 불이 켜진다(지운 할 일의 기록도 센다).
  // 하루 시각을 아직 고르지 않은 회원은 할 일이 없어 꺼져 있다
  private async lights(
    userId: number,
    placements: Placement[],
    now: Date,
  ): Promise<Building> {
    const { manager } = this.dataSource;
    const members = await manager.find(User, {
      select: { id: true, timeZone: true, dayStartHour: true },
      where: { id: In([userId, ...placements.map((p) => p.neighborId)]) },
    });
    const days = members.flatMap(({ id, timeZone, dayStartHour }) =>
      timeZone === null || dayStartHour === null
        ? []
        : [{ id, today: todayFor(now, timeZone, dayStartHour) }],
    );
    const lit = new Set<number>();
    if (days.length > 0) {
      const rows = await manager
        .createQueryBuilder(TodoCompletion, 'completion')
        .innerJoin(Todo, 'todo', 'todo.id = completion.todoId')
        .select('todo.userId', 'id')
        .distinct(true)
        .where(
          new Brackets((either) =>
            days.forEach(({ id, today }, i) =>
              either.orWhere(
                `(todo.userId = :member${i} AND completion.date = :today${i})`,
                { [`member${i}`]: id, [`today${i}`]: today },
              ),
            ),
          ),
        )
        .getRawMany<{ id: number }>();
      for (const { id } of rows) lit.add(id);
    }
    const neighbors: (BuildingWindow | null)[] = Array.from(
      { length: BUILDING_NEIGHBORS },
      () => null,
    );
    for (const { slot, neighborId } of placements) {
      neighbors[slot] = { lit: lit.has(neighborId) };
    }
    return { mine: { lit: lit.has(userId) }, neighbors };
  }

  // 이웃을 바꾸는 요청은 내 회원 행을 쓰기 잠금으로 읽어 한 회원의 요청끼리 차례로 돈다(READ COMMITTED라
  // 잠금을 얻은 뒤의 읽기가 먼저 끝난 요청이 넣은 이웃을 본다). 두 회원이 동시에 서로를 이웃으로 넣으면
  // 이웃 외래 키 검사가 상대 회원 행에 거는 공유 잠금과 엇갈려 교착이 날 수 있어서, 그때는 처음부터 한 번 다시 한다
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
