// 실제 MySQL로 할 일 만들기·날짜별 목록·체크(그날 체크와 받은 별 표시)·고치기·지우기·지난 할 일과 회원 사이의 분리를 확인한다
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
import { TodoCompletion } from '../src/todos/todo-completion.entity.js';
import { Todo } from '../src/todos/todo.entity.js';
import type { TodoDay, TodoView } from '../src/todos/todos.service.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const DAY_MS = 24 * 60 * 60_000;

describe('할 일', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let todos: Repository<Todo>;
  let completions: Repository<TodoCompletion>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 회원의 세션 토큰
  let token = '';

  function call(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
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
  async function member(
    settings: Partial<Pick<User, 'dayStartHour' | 'timeZone'>> = {},
  ): Promise<{ id: number; token: string }> {
    const now = new Date();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: now,
      dayStartHour: 0,
      timeZone: 'Asia/Seoul',
      ...settings,
    });
    const id = identifiers[0].id as number;
    const memberToken = newToken();
    await db.getRepository(UserSession).insert({
      tokenHash: hashToken(memberToken),
      userId: id,
      createdAt: now,
    });
    return { id, token: memberToken };
  }

  async function create(body: unknown, as = token): Promise<TodoView> {
    const res = await call('POST', '/todos', { body, as });
    expect(res.statusCode).toBe(201);
    return res.json<TodoView>();
  }

  async function day(date?: string, as = token): Promise<TodoDay> {
    const res = await call('GET', `/todos${date ? `?date=${date}` : ''}`, {
      as,
    });
    expect(res.statusCode).toBe(200);
    return res.json<TodoDay>();
  }

  async function titlesOn(date: string): Promise<string[]> {
    return (await day(date)).todos.map(({ title }) => title);
  }

  // 물건이 놓인 칸은 응답에 없어서 표에서 읽는다
  async function placed(id: number) {
    const { itemKind, itemSlot } = await todos.findOneByOrFail({ id });
    return { itemKind, itemSlot };
  }

  function setNow(date: Date) {
    vi.setSystemTime(date);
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
    todos = db.getRepository(Todo);
    completions = db.getRepository(TodoCompletion);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    setNow(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 할 일·기록·세션이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    token = (await member()).token;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 401이다', async () => {
    const res = await call('GET', '/todos', { as: 'not-a-session' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'unauthenticated' });
  });

  it('하루 시각을 고르지 않은 회원은 쓸 수 없다', async () => {
    const fresh = await member({ dayStartHour: null, timeZone: null });
    for (const [method, url, body] of [
      ['GET', '/todos', undefined],
      ['POST', '/todos', { title: '물 마시기', date: '2026-11-18' }],
    ] as const) {
      const res = await call(method, url, { body, as: fresh.token });
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({ error: 'day-settings-required' });
    }
    expect(await todos.count()).toBe(0);
  });

  it('오늘은 회원의 시간대와 하루 시각으로 센다', async () => {
    expect((await day()).today).toBe('2026-11-18');
    // 서울 2026-11-19 03:00
    setNow(new Date('2026-11-18T18:00:00Z'));
    expect((await day()).today).toBe('2026-11-19');
    const owl = await member({ dayStartHour: 4 });
    expect((await day(undefined, owl.token)).today).toBe('2026-11-18');
    const newYork = await member({ timeZone: 'America/New_York' });
    expect((await day(undefined, newYork.token)).today).toBe('2026-11-18');
  });

  it('한 번짜리 할 일은 그날 목록에만 나온다', async () => {
    const todo = await create({ title: '  은행 가기 ', date: '2026-11-18' });
    expect(todo).toEqual({
      id: expect.any(Number),
      title: '은행 가기',
      date: '2026-11-18',
      weekdays: null,
      item: null,
      done: false,
      sameDay: false,
      star: false,
    });
    const res = await call('GET', '/todos');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      today: '2026-11-18',
      date: '2026-11-18',
      todos: [todo],
      overdue: [],
    });
    await create({ title: '택배 보내기', date: '2026-11-20' });
    expect(await titlesOn('2026-11-19')).toEqual([]);
    expect(await titlesOn('2026-11-20')).toEqual(['택배 보내기']);
  });

  it('반복 할 일은 만든 날부터 고른 요일에 나온다', async () => {
    const todo = await create({
      title: '운동',
      weekdays: [5, 1, 3],
      item: 'shoes',
    });
    expect(todo).toMatchObject({
      date: '2026-11-18',
      weekdays: [1, 3, 5],
      item: 'shoes',
    });
    await create({
      title: '물 마시기',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      item: 'pot',
    });

    expect(await titlesOn('2026-11-16')).toEqual([]); // 만들기 전 월요일
    expect(await titlesOn('2026-11-18')).toEqual(['운동', '물 마시기']);
    expect(await titlesOn('2026-11-19')).toEqual(['물 마시기']);
    expect(await titlesOn('2026-11-20')).toEqual(['운동', '물 마시기']);
    expect(await titlesOn('2026-11-23')).toEqual(['운동', '물 마시기']);
  });

  it('만들 때 본문과 날짜를 검사한다', async () => {
    const hundred = '🌙'.repeat(100);
    await create({ title: hundred, date: '2026-11-18' });
    expect((await todos.findOneByOrFail({ title: hundred })).title).toBe(
      hundred,
    );

    for (const body of [
      { title: '', date: '2026-11-18' },
      { title: '   ', date: '2026-11-18' },
      { title: '🌙'.repeat(101), date: '2026-11-18' },
      { title: '물', date: '2026-02-30' },
      { title: '물', date: '2026-11-18', weekdays: [1] },
      { title: '물', date: '2026-11-18', note: '메모' },
      { title: '물' },
      { title: '물', weekdays: [], item: 'pot' },
      { title: '물', weekdays: [0], item: 'pot' },
      { title: '물', weekdays: [8], item: 'pot' },
      { title: '물', weekdays: [1, 1], item: 'pot' },
      { title: '물', weekdays: [1.5], item: 'pot' },
      { title: '물', weekdays: [1] },
      { title: '물', weekdays: [1], item: 'lamp' },
      { title: '물', weekdays: [1], item: null },
      { title: '물', date: '2026-11-18', item: 'pot' },
    ]) {
      const res = await call('POST', '/todos', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }

    const past = await call('POST', '/todos', {
      body: { title: '물', date: '2026-11-17' },
    });
    expect(past.statusCode).toBe(400);
    expect(past.json()).toEqual({ error: 'past-date' });
    expect(await todos.count()).toBe(1);
  });

  it('지난 날은 체크하고 앞으로 올 날은 체크하지 않는다', async () => {
    const { id } = await create({
      title: '운동',
      weekdays: [1, 3, 5],
      item: 'shoes',
    });
    expect(
      (await call('PUT', `/todos/${id}/completions/2026-11-18`)).statusCode,
    ).toBe(204);
    // 두 번 눌러도 그대로 성공이다
    expect(
      (await call('PUT', `/todos/${id}/completions/2026-11-18`)).statusCode,
    ).toBe(204);
    expect((await day()).todos[0].done).toBe(true);

    const future = await call('PUT', `/todos/${id}/completions/2026-11-20`);
    expect(future.statusCode).toBe(400);
    expect(future.json()).toEqual({ error: 'future-date' });

    // 다음 주 수요일에 지난 금요일을 체크한다
    setNow(new Date(WED_NOON.getTime() + 7 * DAY_MS));
    expect(
      (await call('PUT', `/todos/${id}/completions/2026-11-20`)).statusCode,
    ).toBe(204);
    expect((await day('2026-11-20')).todos[0].done).toBe(true);
    expect((await day('2026-11-23')).todos[0].done).toBe(false);

    // 요일이 아닌 날, 만들기 전 날
    for (const date of ['2026-11-19', '2026-11-16']) {
      const res = await call('PUT', `/todos/${id}/completions/${date}`);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'not-scheduled' });
    }

    expect(
      (await call('DELETE', `/todos/${id}/completions/2026-11-18`)).statusCode,
    ).toBe(204);
    expect((await day('2026-11-18')).todos[0].done).toBe(false);
    // 기록이 없어도 취소는 성공이다
    expect(
      (await call('DELETE', `/todos/${id}/completions/2026-11-18`)).statusCode,
    ).toBe(204);
    expect(await completions.count()).toBe(1);
  });

  it('오늘 날짜의 체크는 그날 체크로 남아 별을 받고, 지난 날 체크는 기록만 남는다', async () => {
    const { id } = await create({
      title: '운동',
      weekdays: [3],
      item: 'shoes',
    });
    await call('PUT', `/todos/${id}/completions/2026-11-18`);
    expect((await day()).todos[0]).toMatchObject({
      done: true,
      sameDay: true,
      star: true,
    });
    expect(await completions.findOneByOrFail({ todoId: id })).toMatchObject({
      sameDay: true,
    });

    // 다음 주 수요일에 지난 수요일 체크를 취소하고 다시 하면 지난 날 체크다
    setNow(new Date(WED_NOON.getTime() + 7 * DAY_MS));
    await call('DELETE', `/todos/${id}/completions/2026-11-18`);
    await call('PUT', `/todos/${id}/completions/2026-11-18`);
    expect((await day('2026-11-18')).todos[0]).toMatchObject({
      done: true,
      sameDay: false,
      star: false,
    });
    // 이미 체크한 날을 다시 체크해도 처음 체크한 그대로다
    await call('PUT', `/todos/${id}/completions/2026-11-25`);
    setNow(new Date(WED_NOON.getTime() + 8 * DAY_MS));
    await call('PUT', `/todos/${id}/completions/2026-11-25`);
    expect((await day('2026-11-25')).todos[0]).toMatchObject({
      sameDay: true,
      star: true,
    });
  });

  it('별은 그날 체크 가운데 체크한 차례로 하루 10번째까지 받고, 앞 체크를 취소하면 다음 체크가 받는다', async () => {
    const made = [];
    for (let i = 0; i < 12; i++) {
      made.push(await create({ title: `일 ${i}`, date: '2026-11-18' }));
    }
    // 지운 할 일의 그날 체크도 차례에 든다
    for (const [i, todo] of made.entries()) {
      setNow(new Date(WED_NOON.getTime() + i * 60_000));
      await call('PUT', `/todos/${todo.id}/completions/2026-11-18`);
    }
    await call('DELETE', `/todos/${made[0].id}`);
    const stars = async () =>
      (await day()).todos.map(({ title, star }) => [title, star]);
    expect(await stars()).toEqual(
      made.slice(1).map(({ title }, i) => [title, i < 9]),
    );
    expect((await day()).todos.every(({ sameDay }) => sameDay)).toBe(true);

    // 「일 1」을 취소하면 11번째로 체크한 「일 10」이 받는다
    await call('DELETE', `/todos/${made[1].id}/completions/2026-11-18`);
    expect(await stars()).toEqual([
      ['일 1', false],
      ...made.slice(2, 11).map(({ title }) => [title, true]),
      ['일 11', false],
    ]);
  });

  it('한 번짜리는 그 날짜에만 체크한다', async () => {
    const { id } = await create({ title: '은행 가기', date: '2026-11-18' });
    const other = await call('PUT', `/todos/${id}/completions/2026-11-17`);
    expect(other.statusCode).toBe(400);
    expect(other.json()).toEqual({ error: 'not-scheduled' });
    expect(
      (await call('PUT', `/todos/${id}/completions/2026-11-18`)).statusCode,
    ).toBe(204);
  });

  it('제목과 날짜·요일을 고치고, 종류는 바꾸지 않는다', async () => {
    const once = await create({ title: '은행', date: '2026-11-18' });
    const repeat = await create({
      title: '운동',
      weekdays: [3],
      item: 'shoes',
    });

    expect(
      (
        await call('PATCH', `/todos/${once.id}`, {
          body: { title: '은행 가기', date: '2026-11-21' },
        })
      ).statusCode,
    ).toBe(204);
    expect((await day('2026-11-21')).todos).toEqual([
      { ...once, title: '은행 가기', date: '2026-11-21' },
    ]);

    // 수요일에 체크한 뒤 목요일로 바꾸면 수요일에는 기록 때문에 남아 있다
    await call('PUT', `/todos/${repeat.id}/completions/2026-11-18`);
    expect(
      (
        await call('PATCH', `/todos/${repeat.id}`, {
          body: { weekdays: [4] },
        })
      ).statusCode,
    ).toBe(204);
    expect(await titlesOn('2026-11-18')).toEqual(['운동']);
    expect(await titlesOn('2026-11-19')).toEqual(['운동']);
    expect(await titlesOn('2026-11-25')).toEqual([]);

    for (const [id, body] of [
      [once.id, { weekdays: [1] }],
      [once.id, { item: 'pot' }],
      [repeat.id, { date: '2026-11-25' }],
      [repeat.id, { item: 'lamp' }],
      [once.id, { title: '' }],
      [once.id, { done: true }],
    ] as const) {
      const res = await call('PATCH', `/todos/${id}`, { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }

    const past = await call('PATCH', `/todos/${once.id}`, {
      body: { date: '2026-11-17' },
    });
    expect(past.json()).toEqual({ error: 'past-date' });
  });

  it('끝낸 한 번짜리는 날짜를 바꾸지 않는다', async () => {
    const { id } = await create({ title: '은행 가기', date: '2026-11-18' });
    await call('PUT', `/todos/${id}/completions/2026-11-18`);
    const res = await call('PATCH', `/todos/${id}`, {
      body: { date: '2026-11-19' },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'completed' });
    // 날짜를 그대로 보내며 제목만 바꾸는 것은 된다
    expect(
      (
        await call('PATCH', `/todos/${id}`, {
          body: { title: '은행 다녀오기', date: '2026-11-18' },
        })
      ).statusCode,
    ).toBe(204);
  });

  it('지운 할 일은 보이지 않고, 끝낸 기록과 행은 남는다', async () => {
    const { id } = await create({
      title: '운동',
      weekdays: [3],
      item: 'shoes',
    });
    await call('PUT', `/todos/${id}/completions/2026-11-18`);
    expect((await call('DELETE', `/todos/${id}`)).statusCode).toBe(204);
    // 다시 지워도 성공이다
    expect((await call('DELETE', `/todos/${id}`)).statusCode).toBe(204);

    expect(await titlesOn('2026-11-18')).toEqual([]);
    expect(await todos.findOneByOrFail({ id })).toMatchObject({
      title: '운동',
      deletedAt: expect.any(Date),
    });
    expect(await completions.countBy({ todoId: id })).toBe(1);

    for (const [method, url, body] of [
      ['PATCH', `/todos/${id}`, { title: '달리기' }],
      ['PUT', `/todos/${id}/completions/2026-11-18`, undefined],
      ['DELETE', `/todos/${id}/completions/2026-11-18`, undefined],
    ] as const) {
      const res = await call(method, url, { body });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
  });

  it('끝내지 않고 날이 지난 한 번짜리는 지난 할 일이 되고, 모두 오늘로 옮긴다', async () => {
    const left = await create({ title: '은행 가기', date: '2026-11-18' });
    const done = await create({ title: '택배', date: '2026-11-18' });
    await call('PUT', `/todos/${done.id}/completions/2026-11-18`);
    await create({ title: '운동', weekdays: [3], item: 'shoes' });
    const later = await create({ title: '병원', date: '2026-11-19' });
    const gone = await create({ title: '세탁소', date: '2026-11-18' });
    await call('DELETE', `/todos/${gone.id}`);

    setNow(new Date(WED_NOON.getTime() + 2 * DAY_MS)); // 금요일
    const friday = await day();
    expect(friday.overdue).toEqual([left, later]);
    // 지난 날을 봐도 지난 할 일은 같이 온다
    expect((await day('2026-11-18')).overdue).toHaveLength(2);

    const moved = await call('POST', '/todos/overdue/move-to-today');
    expect(moved.statusCode).toBe(204);
    const after = await day();
    expect(after.overdue).toEqual([]);
    expect(after.todos.map(({ title }) => title)).toEqual([
      '은행 가기',
      '병원',
    ]);
    expect(await titlesOn('2026-11-18')).toEqual(['택배', '운동']);
    expect((await todos.findOneByOrFail({ id: gone.id })).date).toBe(
      '2026-11-18',
    );
  });

  it('다른 회원의 할 일은 보이지 않고 손댈 수 없다', async () => {
    const { id } = await create({ title: '은행 가기', date: '2026-11-18' });
    const other = await member();
    expect((await day(undefined, other.token)).todos).toEqual([]);

    for (const [method, url, body] of [
      ['PATCH', `/todos/${id}`, { title: '남의 할 일' }],
      ['DELETE', `/todos/${id}`, undefined],
      ['PUT', `/todos/${id}/completions/2026-11-18`, undefined],
      ['DELETE', `/todos/${id}/completions/2026-11-18`, undefined],
    ] as const) {
      const res = await call(method, url, { body, as: other.token });
      expect(res.statusCode).toBe(404);
    }
    await call('POST', '/todos/overdue/move-to-today', { as: other.token });
    expect(await todos.findOneByOrFail({ id })).toMatchObject({
      title: '은행 가기',
      deletedAt: null,
    });
    expect(await completions.count()).toBe(0);
  });

  it('번호와 날짜 모양이 틀리면 400이다', async () => {
    const { id } = await create({ title: '은행 가기', date: '2026-11-18' });
    for (const [method, url, error] of [
      ['GET', '/todos?date=2026-13-01', 'invalid-date'],
      ['GET', '/todos?date=tomorrow', 'invalid-date'],
      ['PATCH', '/todos/0', 'invalid-id'],
      ['DELETE', '/todos/abc', 'invalid-id'],
      ['PUT', `/todos/${id}/completions/2026-11-31`, 'invalid-date'],
      ['DELETE', `/todos/${id}/completions/20261118`, 'invalid-date'],
    ] as const) {
      const res = await call(method, url, {
        body: method === 'PATCH' ? {} : undefined,
      });
      expect(res.statusCode, url).toBe(400);
      expect(res.json()).toEqual({ error });
    }
  });

  it('반복 할 일의 물건은 그 종류의 빈 칸에 앞에서부터 놓이고, 칸이 차면 놓이지 않는다', async () => {
    const pots: TodoView[] = [];
    for (const title of ['물', '영양제', '스트레칭']) {
      pots.push(await create({ title, weekdays: [3], item: 'pot' }));
    }
    expect(pots.map(({ item }) => item)).toEqual(['pot', 'pot', 'pot']);
    expect(await Promise.all(pots.map(({ id }) => placed(id)))).toEqual([
      { itemKind: 'pot', itemSlot: 0 },
      { itemKind: 'pot', itemSlot: 1 },
      { itemKind: 'pot', itemSlot: null },
    ]);

    // 자란 날이 있는 지운 할 일의 물건도 칸을 차지한다
    await call('PUT', `/todos/${pots[0].id}/completions/2026-11-18`);
    await call('DELETE', `/todos/${pots[0].id}`);
    const walk = await create({ title: '산책', weekdays: [3], item: 'pot' });
    expect((await placed(walk.id)).itemSlot).toBeNull();

    // 종류마다, 회원마다 따로 센다
    const frame = await create({ title: '그림', weekdays: [3], item: 'frame' });
    expect((await placed(frame.id)).itemSlot).toBe(0);
    const other = await member();
    const theirs = await create(
      { title: '물', weekdays: [3], item: 'pot' },
      other.token,
    );
    expect((await placed(theirs.id)).itemSlot).toBe(0);
  });

  it('물건 종류를 바꾸면 놓였던 칸을 비우고 새 종류의 빈 칸에 놓는다', async () => {
    const water = await create({ title: '물', weekdays: [3], item: 'pot' });
    const vitamin = await create({
      title: '영양제',
      weekdays: [3],
      item: 'pot',
    });
    await call('PUT', `/todos/${water.id}/completions/2026-11-18`);

    const res = await call('PATCH', `/todos/${water.id}`, {
      body: { item: 'frame' },
    });
    expect(res.statusCode).toBe(204);
    expect(await placed(water.id)).toEqual({ itemKind: 'frame', itemSlot: 0 });
    expect((await day()).todos[0]).toMatchObject({ item: 'frame', done: true });
    // 비운 화분 칸에 새 화분이 놓인다
    const walk = await create({ title: '산책', weekdays: [3], item: 'pot' });
    expect((await placed(walk.id)).itemSlot).toBe(0);

    // 같은 종류를 보내면 칸은 그대로다
    await call('PATCH', `/todos/${vitamin.id}`, {
      body: { title: '비타민', item: 'pot' },
    });
    expect(await placed(vitamin.id)).toEqual({ itemKind: 'pot', itemSlot: 1 });
    // 칸이 다 찬 종류로 바꾸면 방에 놓이지 않는다
    await call('PATCH', `/todos/${walk.id}`, { body: { item: 'frame' } });
    expect(await placed(walk.id)).toEqual({
      itemKind: 'frame',
      itemSlot: null,
    });
  });

  it('물건을 고르기 전에 만든 반복 할 일은 물건을 골라야 고칠 수 있다', async () => {
    const { id } = await create({
      title: '운동',
      weekdays: [3],
      item: 'shoes',
    });
    // 물건 칸이 생기기 전에 만든 반복 할 일처럼 비운다
    await todos.update({ id }, { itemKind: null, itemSlot: null });
    expect((await day()).todos[0].item).toBeNull();

    for (const body of [{ title: '달리기' }, { weekdays: [1] }]) {
      const res = await call('PATCH', `/todos/${id}`, { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'item-required' });
    }
    expect(await todos.findOneByOrFail({ id })).toMatchObject({
      title: '운동',
      weekdays: 4,
    });

    const res = await call('PATCH', `/todos/${id}`, {
      body: { title: '달리기', item: 'shoes' },
    });
    expect(res.statusCode).toBe(204);
    expect(await placed(id)).toEqual({ itemKind: 'shoes', itemSlot: 0 });
    expect(
      (await call('PATCH', `/todos/${id}`, { body: { title: '아침 달리기' } }))
        .statusCode,
    ).toBe(204);
  });

  it('동시에 물건을 골라도 한 칸에 하나만 놓인다', async () => {
    const pots = await Promise.all(
      ['물', '영양제', '스트레칭', '산책'].map((title) =>
        create({ title, weekdays: [3], item: 'pot' }),
      ),
    );
    const slots = await Promise.all(
      pots.map(async ({ id }) => (await placed(id)).itemSlot),
    );
    expect(slots.filter((slot) => slot !== null).sort()).toEqual([0, 1]);

    // 액자 칸은 하나다
    const changes = await Promise.all(
      pots.map(({ id }) =>
        call('PATCH', `/todos/${id}`, { body: { item: 'frame' } }),
      ),
    );
    expect(changes.map(({ statusCode }) => statusCode)).toEqual([
      204, 204, 204, 204,
    ]);
    const frames = await Promise.all(
      pots.map(async ({ id }) => (await placed(id)).itemSlot),
    );
    expect(frames.filter((slot) => slot !== null)).toEqual([0]);
  });

  it('계정을 지우면 할 일과 끝낸 기록이 같이 지워진다', async () => {
    const { id } = await create({
      title: '운동',
      weekdays: [3],
      item: 'shoes',
    });
    await call('PUT', `/todos/${id}/completions/2026-11-18`);
    expect((await call('DELETE', '/me')).statusCode).toBe(204);
    expect(await todos.count()).toBe(0);
    expect(await completions.count()).toBe(0);
  });
});
