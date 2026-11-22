// 실제 MySQL로 내 방의 별 수가 그날 체크를 따라 늘고 줄며(끝낸 날마다 10개까지, 지난 날 체크는 세지 않는다), 지운 할 일의 기록은 세고
// 다른 회원의 기록은 세지 않는지, 방에 놓인 물건과 자란 날 수를 주는지, 방 꾸미기 아이템을 보유 별(받은 별 − 쓴 별)로 사고
// 산 아이템으로만 꾸민 방을 저장해 내 방에 담는지(꾸미지 않았으면 기본 꾸미기), 동시에 사도 보유 별보다 많이 쓰지 않는지 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { DEFAULT_ROOM_STYLE, type RoomStyle } from '@starlit-days/pixel-art';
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
import type { MyRoom } from '../src/rooms/room.controller.js';
import type { RoomItem } from '../src/rooms/rooms.service.js';
import { UserRoomStyle } from '../src/rooms/user-room-style.entity.js';
import { UserRoomUnlock } from '../src/rooms/user-room-unlock.entity.js';
import { addDays } from '../src/todos/days.js';
import { TodoCompletion } from '../src/todos/todo-completion.entity.js';
import { Todo } from '../src/todos/todo.entity.js';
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
  let styles: Repository<UserRoomStyle>;
  let unlocks: Repository<UserRoomUnlock>;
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

  async function room(as = token): Promise<MyRoom> {
    const res = await call('GET', '/me/room', { as });
    expect(res.statusCode).toBe(200);
    return res.json<MyRoom>();
  }

  // 그 회원이 지난날마다 하나씩 그날 끝낸 기록 count개(별 count개)를 바로 넣는다. 그날 체크가 별이 되는 것은 위에서 따로 확인한다.
  // 끝낸 날이 하루에 하나라 하루 상한에 걸리지 않는다
  async function earn(count: number, as = token): Promise<void> {
    const { userId } = await db
      .getRepository(UserSession)
      .findOneByOrFail({ tokenHash: hashToken(as) });
    const now = new Date();
    const { identifiers } = await db.getRepository(Todo).insert({
      userId,
      title: '별 모으기',
      date: '2026-01-01',
      weekdays: 127,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await db.getRepository(TodoCompletion).insert(
      Array.from({ length: count }, (_, i) => ({
        todoId: identifiers[0].id as number,
        date: addDays('2026-01-01', i),
        completedAt: now,
        sameDay: true,
      })),
    );
  }

  const buy = (part: string, name: string, as = token) =>
    call('POST', '/me/room-style/unlocks', { body: { part, name }, as });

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
    styles = db.getRepository(UserRoomStyle);
    unlocks = db.getRepository(UserRoomUnlock);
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

  it('로그인하지 않으면 내 방, 꾸미기 저장, 아이템 사기 모두 401이고 아무것도 저장하지 않는다', async () => {
    await earn(10);
    for (const [method, url, body] of [
      ['GET', '/me/room', undefined],
      ['PUT', '/me/room-style', DEFAULT_ROOM_STYLE],
      ['POST', '/me/room-style/unlocks', { part: 'wall', name: 'mint' }],
    ] as const) {
      const res = await call(method, url, { as: 'not-a-session', body });
      expect(res.statusCode, url).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
    expect(await styles.count()).toBe(0);
    expect(await unlocks.count()).toBe(0);
  });

  it('끝낸 기록이 없으면 별이 0개이고 물건은 0일로 놓이며, 꾸미지 않은 방은 기본 꾸미기이고 산 아이템·남은 별이 없으며, 응답을 저장하지 않게 한다', async () => {
    await create({ title: '물 마시기', weekdays: EVERY_DAY, item: 'pot' });
    const res = await call('GET', '/me/room');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      stars: 0,
      items: [{ kind: 'pot', slot: 0, days: 0 }],
      style: DEFAULT_ROOM_STYLE,
      balance: 0,
      unlocks: [],
      news: false,
      guestbook: false,
      friends: false,
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('그날 체크마다 별이 하나씩이고, 체크를 취소하면 그 별만 빠진다', async () => {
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

  it('지난 날 체크는 별도 물건 자라기도 없고, 그날 체크를 취소한 뒤 다음 날 다시 체크해도 돌아오지 않는다', async () => {
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    const bank = await create({ title: '은행 가기', date: '2026-11-18' });
    await check(water, '2026-11-18');
    // 목요일에 수요일 일을 체크한다
    vi.setSystemTime(new Date(WED_NOON.getTime() + DAY_MS));
    await check(bank, '2026-11-18');
    expect(await room()).toMatchObject({
      stars: 1,
      balance: 1,
      items: [{ kind: 'pot', slot: 0, days: 1 }],
    });

    await check(water, '2026-11-18', false);
    await check(water, '2026-11-18');
    expect(await room()).toMatchObject({
      stars: 0,
      balance: 0,
      items: [{ kind: 'pot', slot: 0, days: 0 }],
    });
  });

  it('그날 체크는 끝낸 날마다 10개까지 별이 되고, 지운 할 일의 체크도 그 10개에 든다', async () => {
    const todos = [];
    for (let i = 0; i < 12; i++)
      todos.push(await create({ title: `일 ${i}`, date: '2026-11-18' }));
    for (const todo of todos) await check(todo, '2026-11-18');
    expect((await call('DELETE', `/todos/${todos[0].id}`)).statusCode).toBe(
      204,
    );
    expect(await room()).toMatchObject({ stars: 10, balance: 10 });

    // 다음 날 2개를 더 끝내면 2개가 더 쌓인다
    vi.setSystemTime(new Date(WED_NOON.getTime() + DAY_MS));
    for (const title of ['산책', '빨래']) {
      const todo = await create({ title, date: '2026-11-19' });
      await check(todo, '2026-11-19');
    }
    expect(await room()).toMatchObject({ stars: 12, balance: 12 });
  });

  it('하루가 바뀌는 시각 전에 한 체크는 전날의 그날 체크다', async () => {
    await users
      .createQueryBuilder()
      .update()
      .set({ dayStartHour: 4 })
      .execute();
    const water = await create({
      title: '물 마시기',
      weekdays: EVERY_DAY,
      item: 'pot',
    });
    // 목요일 새벽 2시(서울)는 아직 수요일이다
    vi.setSystemTime(new Date('2026-11-18T17:00:00Z'));
    await check(water, '2026-11-18');
    expect(await room()).toMatchObject({
      stars: 1,
      items: [{ kind: 'pot', slot: 0, days: 1 }],
    });
  });

  it('방에 놓인 물건마다 자란 날 수를 주고, 지운 할 일의 물건도 준다', async () => {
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

  it('아이템을 사면 남은 별에서 값만큼 빼고 산 차례대로 산 아이템에 담으며, 유리병의 별은 그대로다', async () => {
    await earn(10);
    let res = await buy('wall', 'mint');
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    vi.setSystemTime(new Date(WED_NOON.getTime() + 60_000));
    expect((await buy('pattern', 'dot')).statusCode).toBe(204);
    expect(await room()).toMatchObject({
      stars: 10,
      balance: 2,
      unlocks: [
        { part: 'wall', name: 'mint' },
        { part: 'pattern', name: 'dot' },
      ],
    });
    // 산 때 치른 별을 남긴다
    expect(
      (await unlocks.find({ order: { createdAt: 'ASC' } })).map(
        ({ part, name, price }) => [part, name, price],
      ),
    ).toEqual([
      ['wall', 'mint', 3],
      ['pattern', 'dot', 5],
    ]);
    // 다른 회원의 남은 별·산 아이템은 따로다
    const other = await member();
    await earn(4, other);
    expect(await room(other)).toMatchObject({ balance: 4, unlocks: [] });
    res = await buy('rug', 'pink', other);
    expect(res.statusCode).toBe(204);
    expect((await room()).balance).toBe(2);
  });

  it('이미 산 아이템은 다시 사도 204이고 별을 더 쓰지 않는다', async () => {
    await earn(3);
    expect((await buy('floor', 'walnut')).statusCode).toBe(204);
    expect((await buy('floor', 'walnut')).statusCode).toBe(204);
    expect(await room()).toMatchObject({
      balance: 0,
      unlocks: [{ part: 'floor', name: 'walnut' }],
    });
    expect(await unlocks.count()).toBe(1);
  });

  it('남은 별이 값보다 적으면 409 not-enough-stars이고 사지 않는다', async () => {
    await earn(4);
    let res = await buy('pattern', 'stripe');
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'not-enough-stars' });
    expect((await buy('curtain', 'white')).statusCode).toBe(204);
    // 남은 별 1
    res = await buy('rug', 'cream');
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'not-enough-stars' });
    expect(await room()).toMatchObject({
      balance: 1,
      unlocks: [{ part: 'curtain', name: 'white' }],
    });
  });

  it('처음부터 가진(값이 0인) 아이템, 모르는 부분·아이템, 틀린 본문은 400 invalid-body이고 사지 않는다', async () => {
    await earn(10);
    for (const body of [
      { part: 'wall', name: 'lilac' },
      { part: 'pattern', name: 'dash' },
      { part: 'curtain', name: 'pink' },
      { part: 'wall', name: 'neon' },
      { part: 'wall', name: 'toString' },
      { part: 'door', name: 'mint' },
      { part: 'toString', name: 'mint' },
      { part: 3, name: 'mint' },
      { part: 'wall' },
      { part: 'wall', name: 'mint', extra: true },
      {},
      undefined,
    ]) {
      const res = await call('POST', '/me/room-style/unlocks', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await unlocks.count()).toBe(0);
    expect((await room()).balance).toBe(10);
  });

  it('체크를 취소해 받은 별이 쓴 별보다 적어지면 보유 별은 마이너스이고, 산 아이템은 그대로 꾸미는 데 쓴다', async () => {
    await earn(3);
    expect((await buy('wall', 'peach')).statusCode).toBe(204);
    // 끝낸 기록 하나가 지워졌다(체크 취소)
    await db.getRepository(TodoCompletion).delete({ date: '2026-01-01' });
    expect(await room()).toMatchObject({
      stars: 2,
      balance: -1,
      unlocks: [{ part: 'wall', name: 'peach' }],
    });
    const res = await call('PUT', '/me/room-style', {
      body: { ...DEFAULT_ROOM_STYLE, wall: 'peach' },
    });
    expect(res.statusCode).toBe(204);
    expect((await buy('rug', 'sky')).statusCode).toBe(409);
  });

  it('동시에 사도 남은 별보다 많이 쓰지 않고, 같은 아이템을 동시에 사도 한 번만 산다', async () => {
    await earn(6);
    const results = await Promise.all([
      buy('wall', 'mint'),
      buy('floor', 'walnut'),
      buy('rug', 'pink'),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([204, 204, 409]);
    expect(await unlocks.count()).toBe(2);
    expect((await room()).balance).toBe(0);

    const other = await member();
    await earn(3, other);
    const same = await Promise.all(
      [1, 2, 3].map(() => buy('curtain', 'sky', other)),
    );
    expect(same.map((r) => r.statusCode)).toEqual([204, 204, 204]);
    expect(await room(other)).toMatchObject({
      balance: 0,
      unlocks: [{ part: 'curtain', name: 'sky' }],
    });
  });

  it('사지 않은 아이템이 하나라도 있으면 꾸미기 저장은 409 locked이고 저장하지 않는다. 다른 회원이 산 아이템도 내 것이 아니다', async () => {
    const other = await member();
    await earn(3, other);
    expect((await buy('rug', 'pink', other)).statusCode).toBe(204);
    await earn(3);
    for (const body of [
      { ...DEFAULT_ROOM_STYLE, wall: 'mint' },
      { ...DEFAULT_ROOM_STYLE, rug: 'pink' },
    ]) {
      const res = await call('PUT', '/me/room-style', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(409);
      expect(res.json()).toEqual({ error: 'locked' });
    }
    expect(await styles.count()).toBe(0);

    expect((await buy('wall', 'mint')).statusCode).toBe(204);
    const res = await call('PUT', '/me/room-style', {
      body: { ...DEFAULT_ROOM_STYLE, wall: 'mint', rug: 'pink' },
    });
    expect(res.statusCode).toBe(409);
    expect(
      (
        await call('PUT', '/me/room-style', {
          body: { ...DEFAULT_ROOM_STYLE, wall: 'mint' },
        })
      ).statusCode,
    ).toBe(204);
    expect((await room()).style).toEqual({
      ...DEFAULT_ROOM_STYLE,
      wall: 'mint',
    });
  });

  it('산 아이템으로 꾸민 방을 저장하면 아는 칸만 내 방에 담고, 다시 꾸미면 행 하나를 바꾸며 처음 꾸민 때는 둔다. 다른 회원의 방은 그대로다', async () => {
    await earn(30);
    for (const [part, name] of [
      ['wall', 'butter'],
      ['pattern', 'dot'],
      ['floor', 'walnut'],
      ['rug', 'sky'],
      ['curtain', 'white'],
      ['wall', 'mint'],
      ['rug', 'pink'],
    ])
      expect((await buy(part, name)).statusCode).toBe(204);
    const cozy: RoomStyle = {
      wall: 'butter',
      pattern: 'dot',
      floor: 'walnut',
      rug: 'sky',
      curtain: 'white',
    };
    let res = await call('PUT', '/me/room-style', {
      body: { ...cozy, extra: 'ignored' },
    });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect((await room()).style).toEqual(cozy);

    const later = new Date(WED_NOON.getTime() + DAY_MS);
    vi.setSystemTime(later);
    const changed: RoomStyle = { ...cozy, wall: 'mint', rug: 'pink' };
    res = await call('PUT', '/me/room-style', { body: changed });
    expect(res.statusCode).toBe(204);
    expect((await room()).style).toEqual(changed);
    const rows = await styles.find();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ createdAt: WED_NOON, updatedAt: later });

    expect((await room(await member())).style).toEqual(DEFAULT_ROOM_STYLE);
  });

  it('틀린 꾸미기는 400 invalid-body이고 저장하지 않는다', async () => {
    for (const body of [
      undefined,
      {},
      { ...DEFAULT_ROOM_STYLE, wall: 'neon' },
      { ...DEFAULT_ROOM_STYLE, pattern: 'toString' },
      { ...DEFAULT_ROOM_STYLE, floor: '#e0bf96' },
      { ...DEFAULT_ROOM_STYLE, rug: 3 },
      { ...DEFAULT_ROOM_STYLE, curtain: undefined },
    ]) {
      const res = await call('PUT', '/me/room-style', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await styles.count()).toBe(0);
  });

  it('계정을 지우면 꾸민 방과 산 아이템도 지워진다', async () => {
    await earn(3);
    expect((await buy('wall', 'sky')).statusCode).toBe(204);
    await call('PUT', '/me/room-style', {
      body: { ...DEFAULT_ROOM_STYLE, wall: 'sky' },
    });
    expect(await styles.count()).toBe(1);
    expect(await unlocks.count()).toBe(1);
    expect((await call('DELETE', '/me')).statusCode).toBe(204);
    expect(await styles.count()).toBe(0);
    expect(await unlocks.count()).toBe(0);
  });
});
