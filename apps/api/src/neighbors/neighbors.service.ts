// 회원의 「이웃」 탭 건물: 이웃을 무작위로 고르고, 탈퇴·쉬는·차단한 이웃과 친구가 된 이웃 칸을 바꾸고, 창문마다 오늘 불이 켜졌는지 센다
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { BUILDING_NEIGHBORS } from '@starlit-days/pixel-art';
import type { Building, NeighborWindow } from '@starlit-days/shared';
import { Brackets, DataSource, type EntityManager, In } from 'typeorm';
import { blockedBetween } from '../blocks/blocked-between.js';
import { isDeadlock } from '../common/mysql-errors.js';
import { sameVillageAs } from '../demo/same-village.js';
import { litToday } from '../todos/lit-today.js';
import { UserAvatar } from '../users/user-avatar.entity.js';
import { COMPLETED_INDEX, JOINED_INDEX, User } from '../users/user.entity.js';
import { toAvatar } from '../users/users.service.js';
import { UserNeighbor } from './user-neighbor.entity.js';

// 이 기간 안에 할 일을 끝냈거나(회원의 마지막으로 끝낸 시각) 가입한 회원이 이웃 후보다. 이웃이 이 기간을 넘기면 쉬는 이웃이라 바꾼다
const ACTIVE_MS = 14 * 24 * 60 * 60_000;
// 이웃 후보 번호를 먼저 뽑을 때 필요한 수보다 더 뽑는 수. 뽑은 회원 가운데 모습·닉네임이 없거나 차단·친구 사이라
// 빠지는 회원이 있어도 필요한 수가 남게 한다
const SAMPLE_SPARE = 40;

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
  // 어느 쪽이든 차단한 회원과 내 친구(건물에는 추천 이웃만 둔다)는 후보가 아니라서, 지금 이웃이면 쉬는 이웃처럼 빠진다.
  // among을 주면 그 회원들 가운데서만, exclude를 주면 그 회원들을 빼고 고른다.
  // among이 없으면 후보를 모두 확인하지 않게, 활동 회원 번호를 limit + SAMPLE_SPARE개 먼저 무작위로 뽑아 그 회원들만 확인한다.
  // 뽑은 번호가 그보다 적으면 활동 회원을 모두 본 것이고, 확인에서 많이 빠져 모자라면 모든 후보에서 다시 고른다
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
    if (among) {
      return this.candidates(manager, userId, since, { among, exclude, limit });
    }
    const size = limit + SAMPLE_SPARE;
    const sample = await this.sample(manager, userId, since, exclude, size);
    const picked = await this.candidates(manager, userId, since, {
      among: sample,
      limit,
    });
    if (picked.length === limit || sample.length < size) return picked;
    return this.candidates(manager, userId, since, { exclude, limit });
  }

  // 나와 같은 마을의 활동 회원(since 뒤에 가입했거나 할 일을 끝낸 회원) 번호를 무작위로 size개까지. 활동 색인 둘의 범위만 읽는다.
  // 두 칸의 OR로 쓰면 옵티마이저가 색인을 쓰지 않아 두 범위의 합(UNION)으로 쓰고, 마지막 체크 쪽 범위를 잘못 어림해
  // 마을 앞부분만 쓰는 다른 색인을 고르므로 색인을 정해 준다
  private async sample(
    manager: EntityManager,
    userId: number,
    since: Date,
    exclude: number[],
    size: number,
  ): Promise<number[]> {
    const { villageId } = await manager.findOneOrFail(User, {
      select: { id: true, villageId: true },
      where: { id: userId },
    });
    const rows = await manager.query<{ id: number }[]>(
      'SELECT `active`.`id` AS `id` FROM (' +
        `SELECT \`id\` FROM \`users\` FORCE INDEX (\`${JOINED_INDEX}\`) WHERE \`village_id\` <=> ? AND \`created_at\` >= ? ` +
        'UNION ' +
        `SELECT \`id\` FROM \`users\` FORCE INDEX (\`${COMPLETED_INDEX}\`) WHERE \`village_id\` <=> ? AND \`last_completed_at\` >= ?` +
        ') `active` WHERE `active`.`id` NOT IN (?) ORDER BY RAND() LIMIT ?',
      [villageId, since, villageId, since, [userId, ...exclude], size],
    );
    return rows.map(({ id }) => id);
  }

  // pick의 후보 조건을 모두 확인하고 무작위로 limit명까지
  private async candidates(
    manager: EntityManager,
    userId: number,
    since: Date,
    {
      among,
      exclude = [],
      limit,
    }: { among?: number[]; exclude?: number[]; limit: number },
  ): Promise<number[]> {
    if (among?.length === 0) return [];
    const query = manager
      .createQueryBuilder(UserAvatar, 'avatar')
      .innerJoin(User, 'user', 'user.id = avatar.userId')
      .select('avatar.userId', 'id')
      .where('avatar.userId <> :userId', { userId })
      .andWhere('user.nickname IS NOT NULL')
      .andWhere(`NOT ${blockedBetween('avatar.userId', ':userId')}`)
      .andWhere(sameVillageAs('user.villageId', ':userId'))
      // 친구 사이는 양쪽에 줄이 있어 내 줄만 본다
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM `friendships` `friendship` WHERE `friendship`.`user_id` = :userId AND `friendship`.`friend_id` = `avatar`.`user_id`)',
      )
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

  // 나와 이웃마다 그 회원의 오늘 날짜로 끝낸 기록이 있으면 불이 켜진다. 이웃 창문에는 이웃의 닉네임과 모습을 붙인다
  private async lights(
    userId: number,
    placements: Placement[],
    now: Date,
  ): Promise<Building> {
    const neighborIds = placements.map((p) => p.neighborId);
    const [lit, members, avatarRows] = await Promise.all([
      litToday(this.dataSource.manager, [userId, ...neighborIds], now),
      neighborIds.length === 0
        ? []
        : this.dataSource.manager.find(User, {
            select: { id: true, nickname: true },
            where: { id: In(neighborIds) },
          }),
      neighborIds.length === 0
        ? []
        : this.dataSource.manager.findBy(UserAvatar, {
            userId: In(neighborIds),
          }),
    ]);
    const nicknames = new Map(members.map((m) => [m.id, m.nickname]));
    const avatars = new Map(
      avatarRows.map((row) => [row.userId, toAvatar(row)]),
    );
    const neighbors: (NeighborWindow | null)[] = Array.from(
      { length: BUILDING_NEIGHBORS },
      () => null,
    );
    for (const { slot, neighborId } of placements) {
      neighbors[slot] = {
        lit: lit.has(neighborId),
        nickname: nicknames.get(neighborId) ?? null,
        avatar: avatars.get(neighborId) ?? null,
      };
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
