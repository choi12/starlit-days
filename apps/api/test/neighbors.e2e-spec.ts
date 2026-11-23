// 실제 MySQL로 「이웃」 탭 건물이 후보(모습이 있고 14일 안에 할 일을 끝냈거나 가입한 회원)에서 이웃을 고르고,
// 다시 봐도 그대로이며, 탈퇴·쉬는 이웃 칸만 같은 자리에서 바꾸고, 창문마다 그 회원의 오늘로 불을 켜는지,
// 새로고침이 지금 이웃을 빼고 다시 고르는지, 먼저 뽑은 활동 회원이 후보가 아니어도 채우는지, 동시 요청과 교착에도 실패하지 않는지 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { BUILDING_NEIGHBORS, DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import type { Building } from '@starlit-days/shared';
import { setTimeout as sleep } from 'node:timers/promises';
import { DataSource, type Repository } from 'typeorm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { hashToken, newToken } from '../src/common/tokens.js';
import { NeighborsService } from '../src/neighbors/neighbors.service.js';
import { UserNeighbor } from '../src/neighbors/user-neighbor.entity.js';
import { TodoCompletion } from '../src/todos/todo-completion.entity.js';
import { Todo } from '../src/todos/todo.entity.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시. 로스앤젤레스는 2026-11-17 저녁 7시다
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const DAY_MS = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

type MemberOptions = {
  avatar?: boolean;
  nickname?: string | null;
  joined?: Date;
  timeZone?: string | null;
  dayStartHour?: number | null;
};

describe('이웃 건물', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let neighbors: Repository<UserNeighbor>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 보는 회원과 그 세션 토큰
  let me = 0;
  let token = '';

  function call(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    as = token,
    body?: unknown,
  ) {
    return app.inject({
      method,
      url,
      headers: {
        authorization: `Bearer ${as}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      payload: body === undefined ? undefined : JSON.stringify(body),
      remoteAddress: client,
    });
  }

  // 회원을 바로 만든다. 기본은 모습·닉네임이 있고 지금 가입했으며 서울 자정에 하루가 바뀌는 회원이다
  async function member({
    avatar = true,
    nickname = '이웃',
    joined = new Date(),
    timeZone = 'Asia/Seoul',
    dayStartHour = 0,
  }: MemberOptions = {}): Promise<number> {
    const { identifiers } = await users.insert({
      createdAt: joined,
      ageConfirmedAt: joined,
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: joined,
      timeZone,
      dayStartHour,
      nickname,
    });
    const id = identifiers[0].id as number;
    if (avatar) {
      await db.getRepository(UserAvatar).insert({
        userId: id,
        ...DEFAULT_AVATARS.f,
        createdAt: joined,
        updatedAt: joined,
      });
    }
    return id;
  }

  // 가입한 지 오래된(30일) 회원. 끝낸 기록이 없으면 후보가 아니다
  const longAgo = (options: MemberOptions = {}) =>
    member({ joined: daysAgo(30), ...options });

  async function session(userId: number): Promise<string> {
    const value = newToken();
    await db.getRepository(UserSession).insert({
      tokenHash: hashToken(value),
      userId,
      createdAt: new Date(),
    });
    return value;
  }

  // date(회원의 하루) 날짜로 할 일 하나를 끝낸 기록을 completedAt 때 남긴다. 회원의 마지막으로 끝낸 시각은
  // 할 일 api처럼 맞춘다(api로 체크해 맞추는 것은 따로 확인한다)
  async function finish(
    userId: number,
    date: string,
    { completedAt = new Date(), deleted = false } = {},
  ): Promise<void> {
    const { identifiers } = await db.getRepository(Todo).insert({
      userId,
      title: '물 마시기',
      date,
      weekdays: null,
      createdAt: completedAt,
      updatedAt: completedAt,
      deletedAt: deleted ? completedAt : null,
    });
    await db.getRepository(TodoCompletion).insert({
      todoId: identifiers[0].id as number,
      date,
      completedAt,
      sameDay: true,
    });
    await users
      .createQueryBuilder()
      .update()
      .set({
        lastCompletedAt: () =>
          'GREATEST(COALESCE(last_completed_at, :at), :at)',
      })
      .setParameter('at', completedAt)
      .where('id = :userId', { userId })
      .execute();
  }

  async function view(path = '', method: 'GET' | 'POST' = 'GET') {
    const res = await call(method, `/me/neighbors${path}`);
    expect(res.statusCode).toBe(200);
    return res.json<Building>();
  }

  const refresh = () => view('/refresh', 'POST');

  // 보는 회원의 이웃 목록(칸 → 이웃 회원 번호)
  async function placements(userId = me): Promise<Map<number, number>> {
    const rows = await neighbors.find({
      where: { userId },
      order: { slot: 'ASC' },
    });
    return new Map(rows.map((row) => [row.slot, row.neighborId]));
  }

  const ids = async (userId = me) =>
    new Set((await placements(userId)).values());

  // 건물 응답에서 이웃 회원의 창문을 찾는다
  async function windowOf(building: Building, neighborId: number) {
    for (const [slot, id] of await placements()) {
      if (id === neighborId) return building.neighbors[slot];
    }
    throw new Error(`이웃이 아니다: ${neighborId}`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(
      new NodeAdapter(nodeAdapterOptions),
    );
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    users = db.getRepository(User);
    neighbors = db.getRepository(UserNeighbor);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 모습·할 일·기록·세션·이웃 목록이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    me = await member();
    token = await session(me);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 두 요청 모두 401이다', async () => {
    for (const [method, url] of [
      ['GET', '/me/neighbors'],
      ['POST', '/me/neighbors/refresh'],
    ] as const) {
      const res = await call(method, url, 'not-a-session');
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
  });

  it('오래전에 가입한 회원도 할 일 api로 체크하면 후보가 되고, 그 체크를 취소하면 다시 빠진다', async () => {
    const returning = await longAgo();
    const as = await session(returning);
    const lastCompletedAt = async () =>
      (await users.findOneByOrFail({ id: returning })).lastCompletedAt;
    const todo = await call('POST', '/todos', as, {
      title: '물 마시기',
      date: '2026-11-18',
    });
    expect(todo.statusCode).toBe(201);
    const completion = `/todos/${todo.json<{ id: number }>().id}/completions/2026-11-18`;
    expect((await call('PUT', completion, as)).statusCode).toBe(204);
    expect(await lastCompletedAt()).toEqual(WED_NOON);
    await view();
    expect(await ids()).toEqual(new Set([returning]));

    expect((await call('DELETE', completion, as)).statusCode).toBe(204);
    expect(await lastCompletedAt()).toBeNull();
    await refresh();
    expect(await ids()).toEqual(new Set());
  });

  it('처음 보면 후보만 앞 칸부터 고르고, 남는 칸은 빈 방이며, 응답을 저장하지 않게 한다', async () => {
    const recent = await longAgo();
    await finish(recent, '2026-11-15', { completedAt: daysAgo(3) });
    const newcomer = await member({ dayStartHour: null, timeZone: null });
    // 모습이 없는 회원, 닉네임이 없는 회원, 15일 전에 마지막으로 끝낸 회원, 오래전에 가입하고 끝낸 적이 없는 회원은 후보가 아니다
    await member({ avatar: false });
    await member({ nickname: null });
    const resting = await longAgo();
    await finish(resting, '2026-11-03', { completedAt: daysAgo(15) });
    await longAgo();

    const res = await call('GET', '/me/neighbors');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const building = res.json<Building>();
    expect(building.neighbors).toHaveLength(BUILDING_NEIGHBORS);
    expect(building.neighbors.slice(0, 2)).toEqual([
      { lit: false, nickname: '이웃', avatar: DEFAULT_AVATARS.f },
      { lit: false, nickname: '이웃', avatar: DEFAULT_AVATARS.f },
    ]);
    expect(building.neighbors.slice(2).every((w) => w === null)).toBe(true);
    expect([...(await placements()).keys()]).toEqual([0, 1]);
    expect(await ids()).toEqual(new Set([recent, newcomer]));
  });

  it('다시 봐도 이웃과 칸이 그대로이고, 빈 칸만 새 후보로 채운다', async () => {
    for (let i = 0; i < BUILDING_NEIGHBORS + 5; i++) await member();
    await view();
    const first = await placements();
    expect(first.size).toBe(BUILDING_NEIGHBORS);
    expect(new Set(first.values()).has(me)).toBe(false);

    await member();
    await view();
    expect(await placements()).toEqual(first);

    // 빈 방이 있는 회원은 있던 이웃을 그 칸에 두고 나머지 칸을 채운다
    const other = await member();
    await neighbors.insert({
      userId: other,
      slot: 3,
      neighborId: me,
      createdAt: new Date(),
    });
    const res = await call('GET', '/me/neighbors', await session(other));
    expect(res.statusCode).toBe(200);
    const filled = await placements(other);
    expect(filled.size).toBe(BUILDING_NEIGHBORS);
    expect(filled.get(3)).toBe(me);
  });

  it('창문은 그 회원의 시간대·하루 시각으로 센 오늘 끝낸 기록이 있으면 켜진다', async () => {
    await finish(me, '2026-11-18');
    // 서울의 오늘(11-18)에 끝냈다
    const seoul = await member();
    await finish(seoul, '2026-11-18');
    // 로스앤젤레스는 아직 11-17이다
    const laToday = await member({ timeZone: 'America/Los_Angeles' });
    await finish(laToday, '2026-11-17');
    const laTomorrow = await member({ timeZone: 'America/Los_Angeles' });
    await finish(laTomorrow, '2026-11-18');
    // 하루가 오후 1시에 바뀌는 회원은 서울 낮 12시에 아직 11-17이다
    const lateStart = await member({ dayStartHour: 13 });
    await finish(lateStart, '2026-11-17');
    // 지난 날 할 일을 오늘 체크한 기록은 그 지난 날짜다
    const pastDay = await member();
    await finish(pastDay, '2026-11-17');
    // 지운 할 일의 기록도 센다
    const deleted = await member();
    await finish(deleted, '2026-11-18', { deleted: true });
    // 하루 시각을 아직 고르지 않은 회원은 꺼져 있다
    const noDay = await member({ timeZone: null, dayStartHour: null });

    const building = await view();
    expect(building.mine).toEqual({ lit: true });
    const lit = async (id: number) => (await windowOf(building, id))?.lit;
    expect(await lit(seoul)).toBe(true);
    expect(await lit(laToday)).toBe(true);
    expect(await lit(laTomorrow)).toBe(false);
    expect(await lit(lateStart)).toBe(true);
    expect(await lit(pastDay)).toBe(false);
    expect(await lit(deleted)).toBe(true);
    expect(await lit(noDay)).toBe(false);
    expect(building.neighbors.filter((w) => w !== null)).toHaveLength(7);
  });

  it('이웃 창문마다 그 이웃의 지금 닉네임과 모습을 주고, 내 창문과 회원 번호는 주지 않는다', async () => {
    const star = await member({ nickname: '별빛' });
    const moon = await member({ nickname: '달빛' });
    let building = await view();
    expect((await windowOf(building, star))?.nickname).toBe('별빛');
    expect((await windowOf(building, moon))?.nickname).toBe('달빛');
    expect((await windowOf(building, star))?.avatar).toEqual(DEFAULT_AVATARS.f);
    expect(building.mine).toEqual({ lit: false });

    await users.update({ id: star }, { nickname: '새벽별' });
    building = await refresh();
    expect((await windowOf(building, star))?.nickname).toBe('새벽별');
    for (const window of building.neighbors)
      if (window)
        expect(Object.keys(window).sort()).toEqual([
          'avatar',
          'lit',
          'nickname',
        ]);
  });

  it('탈퇴한 이웃의 칸은 같은 자리에서 새 후보로 바꾸고, 다른 이웃은 그대로 둔다', async () => {
    const leaving = await member();
    const staying = await member();
    await view();
    const before = await placements();
    const slotOf = (map: Map<number, number>, id: number) =>
      [...map].find(([, neighborId]) => neighborId === id)?.[0];

    await users.delete({ id: leaving });
    const newcomer = await member();
    await view();
    const after = await placements();
    expect(after.size).toBe(2);
    expect(slotOf(after, newcomer)).toBe(slotOf(before, leaving));
    expect(slotOf(after, staying)).toBe(slotOf(before, staying));
  });

  it('쉬는 이웃(14일 넘게 끝내지 않음)의 칸은 볼 때 비우고, 후보가 생기면 그 자리를 채운다', async () => {
    const resting = await longAgo();
    await finish(resting, '2026-11-15', { completedAt: daysAgo(3) });
    const fresh = await member();
    await view();
    const restingSlot = [...(await placements())].find(
      ([, id]) => id === resting,
    )?.[0];

    // 12일 뒤: 마지막으로 끝낸 지 15일, 새 회원은 가입한 지 12일이다
    vi.setSystemTime(new Date(WED_NOON.getTime() + 12 * DAY_MS));
    const building = await view();
    expect(await ids()).toEqual(new Set([fresh]));
    expect(building.neighbors[restingSlot!]).toBeNull();

    const newcomer = await member();
    await view();
    expect((await placements()).get(restingSlot!)).toBe(newcomer);
  });

  it('닉네임이 없는 지금 이웃(닉네임이 생기기 전에 들어온 이웃)은 볼 때 쉬는 이웃처럼 빼고, 그 자리를 후보로 채운다', async () => {
    const unnamed = await member({ nickname: null });
    const named = await member();
    await neighbors.insert([
      { userId: me, slot: 0, neighborId: unnamed, createdAt: new Date() },
      { userId: me, slot: 1, neighborId: named, createdAt: new Date() },
    ]);

    const building = await view();
    expect(await ids()).toEqual(new Set([named]));
    expect(building.neighbors[0]).toBeNull();

    // 닉네임을 지으면 다시 후보가 된다
    await users.update({ id: unnamed }, { nickname: '별빛' });
    await view();
    expect((await placements()).get(0)).toBe(unnamed);
  });

  it('새로고침은 지금 이웃을 빼고 다시 고르고, 후보가 모자라면 지금 이웃을 다시 넣는다', async () => {
    for (let i = 0; i < BUILDING_NEIGHBORS + 6; i++) await member();
    await view();
    const before = await ids();

    const building = await refresh();
    const after = await ids();
    expect(after.size).toBe(BUILDING_NEIGHBORS);
    expect(after.has(me)).toBe(false);
    // 지금 이웃이 아닌 후보 여섯은 모두 들어가고, 남는 13칸은 지금 이웃에서 다시 고른다
    const fresh = [...after].filter((id) => !before.has(id));
    expect(fresh).toHaveLength(6);
    expect(building).toEqual(await view());
    expect([...(await placements()).keys()]).toEqual(
      Array.from({ length: BUILDING_NEIGHBORS }, (_, slot) => slot),
    );
  });

  it('새로고침할 때 쉬는 이웃은 다시 넣지 않는다', async () => {
    const resting = await longAgo();
    await finish(resting, '2026-11-15', { completedAt: daysAgo(3) });
    const fresh = await member();
    await view();
    vi.setSystemTime(new Date(WED_NOON.getTime() + 12 * DAY_MS));
    await refresh();
    expect(await ids()).toEqual(new Set([fresh]));
  });

  it('먼저 뽑은 활동 회원 번호가 후보 확인에서 모두 빠져도, 모든 후보에서 다시 골라 채운다', async () => {
    // 닉네임이 없는 회원은 활동 회원이라 번호 뽑기에는 들지만 후보가 아니다
    const nameless = await Promise.all(
      Array.from({ length: BUILDING_NEIGHBORS + 50 }, () =>
        member({ nickname: null }),
      ),
    );
    const named = new Set([await member(), await member(), await member()]);
    // 무작위로 뽑는 번호를 늘 닉네임이 없는 회원으로 정해, 뽑은 번호만으로는 모자라게 한다
    const sampler = app.get(NeighborsService) as unknown as {
      sample: (
        manager: unknown,
        userId: number,
        since: Date,
        exclude: number[],
        size: number,
      ) => Promise<number[]>;
    };
    const sample = vi
      .spyOn(sampler, 'sample')
      .mockImplementation((_manager, _userId, _since, _exclude, size) =>
        Promise.resolve(nameless.slice(0, size)),
      );
    await view();
    expect(sample).toHaveBeenCalled();
    expect(await ids()).toEqual(named);
  });

  it('처음 보는 요청이 동시에 와도 한 번만 고른다', async () => {
    for (let i = 0; i < BUILDING_NEIGHBORS + 5; i++) await member();
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => call('GET', '/me/neighbors')),
    );
    expect(responses.map((res) => res.statusCode)).toEqual([
      200, 200, 200, 200, 200,
    ]);
    const bodies = responses.map((res) => res.json<Building>());
    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    expect((await placements()).size).toBe(BUILDING_NEIGHBORS);
  });

  it('이웃을 넣다가 교착으로 되돌려지면 처음부터 한 번 다시 한다', async () => {
    const neighbor = await member();
    // 다른 트랜잭션이 이웃 회원 행과 다른 회원 30명을 바꾸고 있다. InnoDB는 교착에서 바꾼 행이 적은 쪽을
    // 되돌리므로 이웃 넣기가 되돌려진다. 값이 같으면 행이 바뀌지 않아 시각을 1초 민다
    const others = await Promise.all(
      Array.from({ length: 30 }, () => member({ avatar: false })),
    );
    const other = db.createQueryRunner();
    await other.connect();
    await other.startTransaction('READ COMMITTED');
    try {
      await other.query(
        'UPDATE users SET last_login_at = last_login_at + INTERVAL 1 SECOND WHERE id IN (?)',
        [[neighbor, ...others]],
      );
      const transaction = vi.spyOn(db, 'transaction');
      const pending = call('POST', '/me/neighbors/refresh');
      // 새로고침이 내 회원 행을 잠글 때까지 기다린다(잠금을 바로 놓는 다른 연결로 본다)
      for (let tries = 0; ; tries++) {
        const free = await db
          .query('SELECT id FROM users WHERE id = ? FOR SHARE NOWAIT', [me])
          .then(
            () => true,
            () => false,
          );
        if (!free) break;
        if (tries > 100) throw new Error('새로고침이 회원 행을 잠그지 않았다');
        await sleep(20);
      }
      // 이웃 회원 행을 쥔 채 내 회원 행을 기다리면 이웃을 넣는 새로고침과 서로 기다린다
      await other.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [me]);
      await other.commitTransaction();

      const res = await pending;
      expect(res.statusCode).toBe(200);
      expect(transaction).toHaveBeenCalledTimes(2);
      expect(await ids()).toEqual(new Set([neighbor]));
    } finally {
      if (other.isTransactionActive) await other.rollbackTransaction();
      await other.release();
    }
  });

  it('내가 탈퇴하면 내 이웃 목록도, 남의 목록에 있던 나도 지워진다', async () => {
    const other = await member();
    await view();
    await call('GET', '/me/neighbors', await session(other));
    expect(await neighbors.countBy({ neighborId: me })).toBe(1);

    await users.delete({ id: me });
    expect(await neighbors.countBy({ userId: me })).toBe(0);
    expect(await neighbors.countBy({ neighborId: me })).toBe(0);
  });
});
