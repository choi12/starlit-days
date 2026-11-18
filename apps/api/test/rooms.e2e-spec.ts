// 실제 MySQL로 내 방의 별 수가 끝낸 기록을 따라 늘고 줄며, 지운 할 일의 기록은 세고 다른 회원의 기록은 세지 않는지,
// 방에 놓인 물건과 끝낸 날 수를 주는지 확인한다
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
import type { Room, RoomItem } from '../src/rooms/rooms.service.js';
import type { TodoView } from '../src/todos/todos.service.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const DAY_MS = 24 * 60 * 60_000;
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

describe('내 방', () => {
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

  async function check(
    todo: TodoView,
    date: string,
    done = true,
    as = token,
  ): Promise<void> {
    const res = await call(
      done ? 'PUT' : 'DELETE',
      `/todos/${todo.id}/completions/${date}`,
      { as },
    );
    expect(res.statusCode).toBe(204);
  }

  async function room(as = token): Promise<Room> {
    const res = await call('GET', '/me/room', { as });
    expect(res.statusCode).toBe(200);
    return res.json<Room>();
  }

  async function stars(as = token): Promise<number> {
    return (await room(as)).stars;
  }

  async function items(as = token): Promise<RoomItem[]> {
    return (await room(as)).items;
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
    const res = await call('GET', '/me/room', { as: 'not-a-session' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'unauthenticated' });
  });

  it('끝낸 기록이 없으면 별이 0개이고 물건은 0일로 놓이며, 응답을 저장하지 않게 한다', async () => {
    await create({ title: '물 마시기', weekdays: EVERY_DAY, item: 'pot' });
    const res = await call('GET', '/me/room');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      stars: 0,
      items: [{ kind: 'pot', slot: 0, days: 0 }],
      news: false,
      guestbook: false,
      friends: false,
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('끝낸 기록마다 별이 하나씩이고, 체크를 취소하면 그 별만 빠진다', async () => {
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    const bank = await create({ title: '은행 가기', date: '2026-11-18' });
    await check(water, '2026-11-18');
    await check(bank, '2026-11-18');
    // 반복 할 일은 끝낸 날마다 센다
    vi.setSystemTime(new Date(WED_NOON.getTime() + DAY_MS));
    await check(water, '2026-11-19');
    expect(await stars()).toBe(3);

    await check(water, '2026-11-18', false);
    expect(await stars()).toBe(2);
  });

  it('지운 할 일의 기록도 센다', async () => {
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    await check(water, '2026-11-18');
    const res = await call('DELETE', `/todos/${water.id}`);
    expect(res.statusCode).toBe(204);
    expect(await stars()).toBe(1);
  });

  it('다른 회원의 기록은 세지 않는다', async () => {
    const other = await member();
    const theirs = await create({ title: '산책', date: '2026-11-18' }, other);
    await check(theirs, '2026-11-18', true, other);
    const mine = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    await check(mine, '2026-11-18');
    expect(await stars()).toBe(1);
    expect(await stars(other)).toBe(1);
  });

  it('방에 놓인 물건마다 끝낸 날 수를 주고, 지운 할 일의 물건도 준다', async () => {
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    const run = await create({ title: '달리기', weekdays: [3], item: 'shoes' });
    await create({ title: '은행 가기', date: '2026-11-18' });
    await check(water, '2026-11-18');
    await check(run, '2026-11-18');
    vi.setSystemTime(new Date(WED_NOON.getTime() + DAY_MS));
    await check(water, '2026-11-19');
    expect(await items()).toEqual([
      { kind: 'pot', slot: 0, days: 2 },
      { kind: 'shoes', slot: 0, days: 1 },
    ]);

    expect((await call('DELETE', `/todos/${water.id}`)).statusCode).toBe(204);
    expect(await items()).toContainEqual({ kind: 'pot', slot: 0, days: 2 });
  });

  it('칸에 놓이지 않은 물건과 다른 회원의 물건은 주지 않는다', async () => {
    // 액자 칸은 하나다
    await create({ title: '그림 그리기', weekdays: [1], item: 'frame' });
    await create({ title: '사진 찍기', weekdays: [2], item: 'frame' });
    const other = await member();
    await create({ title: '책 읽기', weekdays: [3], item: 'shelf' }, other);
    expect(await items()).toEqual([{ kind: 'frame', slot: 0, days: 0 }]);
    expect(await items(other)).toEqual([{ kind: 'shelf', slot: 0, days: 0 }]);
  });
});
