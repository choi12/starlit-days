// 실제 MySQL로 모은 물건 목록이 지운 할 일·놓이지 않은 물건까지 주는지, 칸에 놓기·빼기·맞바꾸기가 한 칸에 하나만
// 두는지, 칸 번호·다른 회원·한 번짜리 할 일을 막는지, 자란 날 없이 지운 할 일의 물건은 같이 없어지고 지운 습관의 물건은 버릴 수 있는지 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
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
import type { CollectedItem, Room } from '../src/rooms/rooms.service.js';
import type { TodoView } from '../src/todos/todos.service.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const DAY_MS = 24 * 60 * 60_000;
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

describe('모은 물건', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 회원의 세션 토큰
  let token = '';

  function call(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    { body, as = token }: { body?: unknown; as?: string } = {},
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

  // 하루 시각과 시간대를 고른 회원과 세션을 바로 만든다
  async function member(): Promise<string> {
    const now = new Date();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: now,
      dayStartHour: 0,
      timeZone: 'Asia/Seoul',
    });
    const memberToken = newToken();
    await db.getRepository(UserSession).insert({
      tokenHash: hashToken(memberToken),
      userId: identifiers[0].id as number,
      createdAt: now,
    });
    return memberToken;
  }

  async function create(body: unknown, as = token): Promise<TodoView> {
    const res = await call('POST', '/todos', { body, as });
    expect(res.statusCode).toBe(201);
    return res.json<TodoView>();
  }

  // 매주 수요일에 하는 반복 할 일과 그 물건
  const habit = (title: string, item: string, as = token) =>
    create({ title, weekdays: [3], item }, as);

  async function check(todo: TodoView, date: string): Promise<void> {
    const res = await call('PUT', `/todos/${todo.id}/completions/${date}`);
    expect(res.statusCode).toBe(204);
  }

  function place(todo: TodoView, slot: number | null, as = token) {
    return call('PUT', `/me/items/${todo.id}/slot`, { body: { slot }, as });
  }

  async function placed(todo: TodoView, slot: number | null): Promise<void> {
    expect((await place(todo, slot)).statusCode).toBe(204);
  }

  async function items(as = token): Promise<CollectedItem[]> {
    const res = await call('GET', '/me/items', { as });
    expect(res.statusCode).toBe(200);
    return res.json<{ items: CollectedItem[] }>().items;
  }

  // 할 일 번호 순으로 각 물건이 놓인 칸
  async function slots(): Promise<(number | null)[]> {
    return (await items()).map(({ slot }) => slot);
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
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 할 일·기록·세션이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    token = await member();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 401이다', async () => {
    for (const res of [
      await call('GET', '/me/items', { as: 'not-a-session' }),
      await call('PUT', '/me/items/1/slot', {
        body: { slot: 0 },
        as: 'not-a-session',
      }),
      await call('DELETE', '/me/items/1', { as: 'not-a-session' }),
    ]) {
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
  });

  it('물건을 고른 할 일을 지운 것과 놓이지 않은 것까지 자란 날 수와 함께 주고, 응답을 저장하지 않게 한다', async () => {
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    const draw = await habit('그림 그리기', 'frame');
    const photo = await habit('사진 찍기', 'frame');
    await create({ title: '은행 가기', date: '2026-11-18' });
    await habit('책 읽기', 'shelf', await member());
    await check(water, '2026-11-18');
    await check(draw, '2026-11-18');
    vi.setSystemTime(new Date(WED_NOON.getTime() + DAY_MS));
    await check(water, '2026-11-19');
    expect((await call('DELETE', `/todos/${draw.id}`)).statusCode).toBe(204);

    const res = await call('GET', '/me/items');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      items: [
        {
          id: water.id,
          title: '물 마시기',
          kind: 'pot',
          slot: 0,
          days: 2,
          deleted: false,
        },
        {
          id: draw.id,
          title: '그림 그리기',
          kind: 'frame',
          slot: 0,
          days: 1,
          deleted: true,
        },
        {
          id: photo.id,
          title: '사진 찍기',
          kind: 'frame',
          slot: null,
          days: 0,
          deleted: false,
        },
      ],
    });
  });

  it('빼면 방에서 사라지고, 빈 칸에는 다시 놓거나 새 물건이 들어간다', async () => {
    const water = await habit('물 마시기', 'pot');
    const stretch = await habit('스트레칭', 'pot');
    await check(water, '2026-11-18');

    await placed(water, null);
    expect(await slots()).toEqual([null, 1]);
    expect((await call('GET', '/me/room')).json<Room>().items).toEqual([
      { kind: 'pot', slot: 1, days: 0 },
    ]);
    // 이미 뺀 물건을 다시 빼도 성공이다
    await placed(water, null);

    const walk = await habit('산책', 'pot');
    expect(await slots()).toEqual([null, 1, 0]);

    // 빈 칸으로 옮기면 옛 칸이 빈다
    await placed(walk, null);
    await placed(stretch, 0);
    expect(await slots()).toEqual([null, 0, null]);
    await placed(water, 1);
    expect(await slots()).toEqual([1, 0, null]);
    expect((await call('GET', '/me/room')).json<Room>().items).toEqual([
      { kind: 'pot', slot: 1, days: 1 },
      { kind: 'pot', slot: 0, days: 0 },
    ]);
  });

  it('모은 물건을 찬 칸에 놓으면 있던 물건이 모은 물건으로 가고, 놓인 물건끼리는 자리를 바꾼다', async () => {
    const draw = await habit('그림 그리기', 'frame');
    const photo = await habit('사진 찍기', 'frame');
    expect(await slots()).toEqual([0, null]);
    await placed(photo, 0);
    expect(await slots()).toEqual([null, 0]);

    const water = await habit('물 마시기', 'pot');
    await habit('스트레칭', 'pot');
    expect(await slots()).toEqual([null, 0, 0, 1]);
    await placed(water, 1);
    expect(await slots()).toEqual([null, 0, 1, 0]);
    // 같은 칸이면 그대로다
    await placed(water, 1);
    expect(await slots()).toEqual([null, 0, 1, 0]);

    // 지운 할 일의 물건도 놓을 수 있다
    await check(draw, '2026-11-18');
    expect((await call('DELETE', `/todos/${draw.id}`)).statusCode).toBe(204);
    await placed(draw, 0);
    expect(await slots()).toEqual([0, null, 1, 0]);
  });

  it('칸 번호와 본문 모양이 틀리면 400이다', async () => {
    const draw = await habit('그림 그리기', 'frame');
    const water = await habit('물 마시기', 'pot');
    // 액자 칸은 하나, 화분 칸은 둘이다
    for (const [todo, slot] of [
      [draw, 1],
      [water, 2],
    ] as const) {
      const res = await place(todo, slot);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-slot' });
    }
    for (const body of [
      {},
      { slot: -1 },
      { slot: 0.5 },
      { slot: '0' },
      { slot: 0, kind: 'pot' },
    ]) {
      const res = await call('PUT', `/me/items/${draw.id}/slot`, { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    const res = await call('PUT', '/me/items/abc/slot', { body: { slot: 0 } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'invalid-id' });
    expect(await slots()).toEqual([0, 0]);
  });

  it('다른 회원의 물건, 한 번짜리 할 일, 없는 할 일은 404다', async () => {
    const other = await member();
    const theirs = await habit('책 읽기', 'shelf', other);
    const once = await create({ title: '은행 가기', date: '2026-11-18' });
    for (const todo of [theirs, once, { ...once, id: once.id + 100 }]) {
      const res = await place(todo, 0);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
    expect((await place(theirs, null)).statusCode).toBe(404);
    expect((await items(other)).map(({ slot }) => slot)).toEqual([0]);
  });

  it('자란 날 없이 지운 할 일의 물건은 방 칸과 모은 물건에서 같이 없어지고, 지난 날 체크만 있어도 그렇다', async () => {
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    const stretch = await habit('스트레칭', 'pot');
    const draw = await habit('그림 그리기', 'frame');
    // 목요일에 수요일 일을 체크한다(지난 날 체크라 자라지 않는다)
    vi.setSystemTime(new Date(WED_NOON.getTime() + DAY_MS));
    await check(water, '2026-11-18');
    for (const todo of [water, draw])
      expect((await call('DELETE', `/todos/${todo.id}`)).statusCode).toBe(204);
    expect((await items()).map(({ id }) => id)).toEqual([stretch.id]);
    expect((await call('GET', '/me/room')).json<Room>().items).toEqual([
      { kind: 'pot', slot: 1, days: 0 },
    ]);
    // 비운 칸에 새 물건이 들어간다
    await habit('산책', 'pot');
    expect(await slots()).toEqual([1, 0]);
    // 다시 지워도 성공이고, 없어진 물건은 놓을 수 없다
    expect((await call('DELETE', `/todos/${water.id}`)).statusCode).toBe(204);
    expect((await place(water, 0)).statusCode).toBe(404);
  });

  it('지운 습관의 물건을 버리면 방 칸과 모은 물건에서 사라지고, 받은 별은 그대로다', async () => {
    const draw = await habit('그림 그리기', 'frame');
    await check(draw, '2026-11-18');
    expect((await call('DELETE', `/todos/${draw.id}`)).statusCode).toBe(204);
    expect(await slots()).toEqual([0]);

    const res = await call('DELETE', `/me/items/${draw.id}`);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(await items()).toEqual([]);
    expect((await call('GET', '/me/room')).json<Room>()).toMatchObject({
      stars: 1,
      items: [],
    });
    // 비운 칸에 새 물건이 들어가고, 버린 물건은 다시 버리거나 놓을 수 없다
    await habit('사진 찍기', 'frame');
    expect(await slots()).toEqual([0]);
    expect((await call('DELETE', `/me/items/${draw.id}`)).statusCode).toBe(404);
    expect((await place(draw, 0)).statusCode).toBe(404);
  });

  it('지우지 않은 할 일의 물건은 버리지 않고(409 not-deleted), 다른 회원의 물건·한 번짜리·없는 할 일은 404, 번호가 틀리면 400이다', async () => {
    const water = await habit('물 마시기', 'pot');
    let res = await call('DELETE', `/me/items/${water.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'not-deleted' });

    const other = await member();
    const theirs = await habit('책 읽기', 'shelf', other);
    for (const [method, url] of [
      ['PUT', `/todos/${theirs.id}/completions/2026-11-18`],
      ['DELETE', `/todos/${theirs.id}`],
    ] as const)
      expect((await call(method, url, { as: other })).statusCode).toBe(204);
    const once = await create({ title: '은행 가기', date: '2026-11-18' });
    for (const id of [theirs.id, once.id, once.id + 100]) {
      res = await call('DELETE', `/me/items/${id}`);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
    res = await call('DELETE', '/me/items/abc');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'invalid-id' });
    expect(await slots()).toEqual([0]);
    expect((await items(other)).map(({ slot }) => slot)).toEqual([0]);
  });

  it('동시에 같은 칸에 놓아도 한 칸에 하나만 놓인다', async () => {
    const frames = await Promise.all(
      ['그림', '사진', '일기', '편지'].map((title) => habit(title, 'frame')),
    );
    const results = await Promise.all(frames.map((todo) => place(todo, 0)));
    expect(results.map(({ statusCode }) => statusCode)).toEqual([
      204, 204, 204, 204,
    ]);
    expect((await slots()).filter((slot) => slot !== null)).toEqual([0]);

    // 화분 둘이 서로의 칸으로 동시에 옮겨도 두 칸에 하나씩이다
    const water = await habit('물 마시기', 'pot');
    const stretch = await habit('스트레칭', 'pot');
    const swaps = await Promise.all([place(water, 1), place(stretch, 0)]);
    expect(swaps.map(({ statusCode }) => statusCode)).toEqual([204, 204]);
    const pots = (await items()).filter(({ kind }) => kind === 'pot');
    expect(pots.map(({ slot }) => slot).sort()).toEqual([0, 1]);
  });
});
