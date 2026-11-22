// 실제 MySQL로 「이웃」 탭 건물의 칸 번호로 이웃 방을 구경하면 주인의 방(모습·별·놓인 물건·꾸민 방)을 주고 방 주인의 하루로
// 방문을 하루 한 줄 남기는지, 응원이 하루 한 번이고 다음 날 다시 되는지, 내 건물에 없는 칸은 볼 수 없는지,
// 방 열쇠로는 내 건물에 없는 이웃의 방도 같이 구경·응원하는지(없는·내 열쇠는 404), 탈퇴하면 방문 기록이 같이 지워지는지 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import {
  BUILDING_NEIGHBORS,
  DEFAULT_AVATARS,
  DEFAULT_ROOM_STYLE,
  type RoomStyle,
} from '@starlit-days/pixel-art';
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
import type { NeighborRoom } from '../src/neighbors/neighbor-rooms.service.js';
import { RoomVisit } from '../src/neighbors/room-visit.entity.js';
import { UserNeighbor } from '../src/neighbors/user-neighbor.entity.js';
import { UserRoomStyle } from '../src/rooms/user-room-style.entity.js';
import { TodoCompletion } from '../src/todos/todo-completion.entity.js';
import { Todo } from '../src/todos/todo.entity.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserPetName } from '../src/users/user-pet-name.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시. 로스앤젤레스는 2026-11-17 저녁 7시다
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const HOUR_MS = 60 * 60_000;
const EVERY_DAY = 127;

type MemberOptions = {
  nickname?: string | null;
  timeZone?: string | null;
  dayStartHour?: number | null;
};

describe('이웃 방 구경·응원', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let visits: Repository<RoomVisit>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 구경하는 회원과 그 세션 토큰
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

  // 모습이 있는 회원을 바로 만든다. 기본은 닉네임이 있고 서울 자정에 하루가 바뀌는 회원이다
  async function member({
    nickname = '이웃',
    timeZone = 'Asia/Seoul',
    dayStartHour = 0,
  }: MemberOptions = {}): Promise<number> {
    const now = new Date();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: now,
      timeZone,
      dayStartHour,
      nickname,
    });
    const id = identifiers[0].id as number;
    await db.getRepository(UserAvatar).insert({
      userId: id,
      ...DEFAULT_AVATARS.m,
      pet: 'bear',
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }

  async function session(userId: number): Promise<string> {
    const value = newToken();
    await db.getRepository(UserSession).insert({
      tokenHash: hashToken(value),
      userId,
      createdAt: new Date(),
    });
    return value;
  }

  // userId의 건물 slot 칸에 이웃을 넣는다
  async function neighbor(slot: number, neighborId: number, userId = me) {
    await db.getRepository(UserNeighbor).insert({
      userId,
      slot,
      neighborId,
      createdAt: new Date(),
    });
  }

  // 화분을 키우는 매일 할 일 하나를 dates 날짜마다 그날 끝낸 회원의 방
  async function grow(userId: number, dates: string[]): Promise<void> {
    const now = new Date();
    const { identifiers } = await db.getRepository(Todo).insert({
      userId,
      title: '물 주기',
      date: '2026-11-01',
      weekdays: EVERY_DAY,
      itemKind: 'pot',
      itemSlot: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await db.getRepository(TodoCompletion).insert(
      dates.map((date) => ({
        todoId: identifiers[0].id as number,
        date,
        completedAt: now,
        sameDay: true,
      })),
    );
  }

  async function visit(slot = 0, as = token): Promise<NeighborRoom> {
    const res = await call('POST', `/me/neighbors/${slot}/visits`, as);
    expect(res.statusCode).toBe(200);
    return res.json<NeighborRoom>();
  }

  async function cheer(slot = 0, as = token): Promise<void> {
    const res = await call('PUT', `/me/neighbors/${slot}/cheer`, as);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
  }

  // 그 회원의 방 열쇠
  async function key(userId: number): Promise<string> {
    return (await users.findOneByOrFail({ id: userId })).roomKey;
  }

  const rows = () =>
    visits.find({ order: { ownerId: 'ASC', day: 'ASC', visitorId: 'ASC' } });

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
    visits = db.getRepository(RoomVisit);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 모습·할 일·세션·이웃 목록·방문 기록이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    me = await member();
    token = await session(me);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 칸·열쇠 요청 모두 401이다', async () => {
    const room = `/rooms/${await key(await member())}`;
    for (const [method, url] of [
      ['POST', '/me/neighbors/0/visits'],
      ['PUT', '/me/neighbors/0/cheer'],
      ['POST', `${room}/visits`],
      ['PUT', `${room}/cheer`],
    ] as const) {
      const res = await call(method, url, 'not-a-session');
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
  });

  it('빈 칸, 칸 수를 넘는 칸, 칸 번호가 아닌 것은 404이고 아무것도 남기지 않는다', async () => {
    await neighbor(1, await member());
    for (const slot of ['0', String(BUILDING_NEIGHBORS), '01', '-1', 'x']) {
      for (const [method, url] of [
        ['POST', `/me/neighbors/${slot}/visits`],
        ['PUT', `/me/neighbors/${slot}/cheer`],
      ] as const) {
        const res = await call(method, url);
        expect(res.statusCode, `${method} ${slot}`).toBe(404);
        expect(res.json()).toEqual({ error: 'not-found' });
      }
    }
    expect(await rows()).toEqual([]);
  });

  it('구경하면 주인의 모습·닉네임·별 수·놓인 물건·꾸민 방을 주고, 회원 번호와 펫 이름은 주지 않으며, 방문을 한 줄 남긴다', async () => {
    const owner = await member({ nickname: '별빛' });
    await grow(owner, ['2026-11-16', '2026-11-17', '2026-11-18']);
    await db.getRepository(UserPetName).insert({
      userId: owner,
      pet: 'bear',
      name: '보리',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const style: RoomStyle = {
      wall: 'peach',
      pattern: 'stripe',
      floor: 'cherry',
      rug: 'cream',
      curtain: 'mint',
    };
    // 아이템을 사고 꾸미는 요청은 내 방 테스트에서 따로 확인한다
    await db.getRepository(UserRoomStyle).insert({
      userId: owner,
      ...style,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await neighbor(3, owner);

    expect(await visit(3)).toEqual({
      avatar: { ...DEFAULT_AVATARS.m, pet: 'bear' },
      nickname: '별빛',
      stars: 3,
      items: [{ kind: 'pot', slot: 1, days: 3 }],
      style,
      cheered: false,
      friend: 'none',
    });
    expect(await rows()).toEqual([
      {
        id: expect.any(Number),
        ownerId: owner,
        day: '2026-11-18',
        visitorId: me,
        visitedAt: WED_NOON,
        cheeredAt: null,
      },
    ]);
  });

  it('닉네임이 생기기 전에 건물에 들어온 이웃이 아직 짓지 않았으면 닉네임은 null이다', async () => {
    await neighbor(0, await member({ nickname: null }));
    expect((await visit()).nickname).toBeNull();
  });

  it('같은 날 다시 구경해도 처음 온 때 그대로 한 줄이다', async () => {
    const owner = await member();
    await neighbor(0, owner);
    await visit();
    vi.setSystemTime(new Date(WED_NOON.getTime() + 3 * HOUR_MS));
    await visit();
    expect(await rows()).toMatchObject([
      { day: '2026-11-18', visitedAt: WED_NOON },
    ]);
  });

  it('방문의 날은 방 주인의 시간대·하루 시각으로 센 날이고, 주인에게 하루 시각이 없으면 구경한 회원의 날이다', async () => {
    // 로스앤젤레스는 아직 11-17 저녁이다
    const la = await member({ timeZone: 'America/Los_Angeles' });
    // 서울 낮 12시지만 하루가 오후 1시에 바뀌는 주인은 아직 11-17이다
    const late = await member({ dayStartHour: 13 });
    const unset = await member({ timeZone: null, dayStartHour: null });
    await neighbor(0, la);
    await neighbor(1, late);
    await neighbor(2, unset);
    for (const slot of [0, 1, 2]) await visit(slot);
    const days = new Map((await rows()).map((r) => [r.ownerId, r.day]));
    expect(days).toEqual(
      new Map([
        [la, '2026-11-17'],
        [late, '2026-11-17'],
        [unset, '2026-11-18'],
      ]),
    );
  });

  it('응원하면 오늘 응원했다고 나오고, 같은 날 다시 응원해도 처음 응원한 때 그대로다', async () => {
    const owner = await member();
    await neighbor(0, owner);
    await visit();
    await cheer();
    expect((await visit()).cheered).toBe(true);
    vi.setSystemTime(new Date(WED_NOON.getTime() + HOUR_MS));
    await cheer();
    expect(await rows()).toMatchObject([
      { day: '2026-11-18', visitedAt: WED_NOON, cheeredAt: WED_NOON },
    ]);
  });

  it('구경하지 않고 응원해도 방문과 응원이 함께 남는다', async () => {
    const owner = await member();
    await neighbor(0, owner);
    await cheer();
    expect(await rows()).toMatchObject([
      {
        ownerId: owner,
        visitorId: me,
        visitedAt: WED_NOON,
        cheeredAt: WED_NOON,
      },
    ]);
  });

  it('방 주인의 하루가 바뀌면 다시 응원할 수 있고 방문도 새 날로 남는다', async () => {
    const owner = await member();
    await neighbor(0, owner);
    await cheer();
    // 서울 다음 날 아침 9시
    const next = new Date('2026-11-19T00:00:00Z');
    vi.setSystemTime(next);
    expect((await visit()).cheered).toBe(false);
    await cheer();
    expect(await rows()).toMatchObject([
      { day: '2026-11-18', cheeredAt: WED_NOON },
      { day: '2026-11-19', visitedAt: next, cheeredAt: next },
    ]);
  });

  it('칸 번호는 내 건물의 칸이라, 다른 회원 건물의 이웃은 그 칸 번호로 볼 수 없다', async () => {
    const other = await member();
    const theirs = await member();
    const theirFirst = await member();
    const mine = await member();
    await neighbor(5, theirs, other);
    await neighbor(0, theirFirst, other);
    await neighbor(0, mine);
    const res = await call('POST', '/me/neighbors/5/visits');
    expect(res.statusCode).toBe(404);
    // 같은 칸 번호라도 회원마다 다른 이웃이다
    await visit(0);
    await visit(0, await session(other));
    const pairs = new Set(
      (await rows()).map((r) => `${r.visitorId}→${r.ownerId}`),
    );
    expect(pairs).toEqual(new Set([`${me}→${mine}`, `${other}→${theirFirst}`]));
  });

  it('열쇠로는 내 건물에 없는 이웃의 방도 칸 방과 같이 구경하고, 방 주인의 하루로 방문을 남긴다', async () => {
    // 로스앤젤레스는 아직 11-17 저녁이다
    const owner = await member({
      nickname: '별빛',
      timeZone: 'America/Los_Angeles',
    });
    await grow(owner, ['2026-11-16', '2026-11-17']);
    const res = await call('POST', `/rooms/${await key(owner)}/visits`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      avatar: { ...DEFAULT_AVATARS.m, pet: 'bear' },
      nickname: '별빛',
      stars: 2,
      items: [{ kind: 'pot', slot: 1, days: 2 }],
      style: DEFAULT_ROOM_STYLE,
      cheered: false,
      friend: 'none',
    });
    expect(await rows()).toEqual([
      {
        id: expect.any(Number),
        ownerId: owner,
        day: '2026-11-17',
        visitorId: me,
        visitedAt: WED_NOON,
        cheeredAt: null,
      },
    ]);
  });

  it('열쇠로 응원해도 방 주인의 하루에 한 번이고, 칸으로 연 같은 방과 같은 줄이다', async () => {
    const owner = await member();
    await neighbor(0, owner);
    const room = `/rooms/${await key(owner)}`;
    const res = await call('PUT', `${room}/cheer`);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect((await visit(0)).cheered).toBe(true);
    vi.setSystemTime(new Date(WED_NOON.getTime() + HOUR_MS));
    expect((await call('PUT', `${room}/cheer`)).statusCode).toBe(204);
    expect(await rows()).toMatchObject([
      { ownerId: owner, visitedAt: WED_NOON, cheeredAt: WED_NOON },
    ]);
  });

  it('형식이 틀린 열쇠, 맞는 회원이 없는 열쇠, 내 열쇠는 404이고 아무것도 남기지 않는다', async () => {
    await member();
    for (const roomKey of [
      'short',
      'AAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAA.',
      'AAAAAAAAAAAAAAAA',
      await key(me),
    ]) {
      for (const [method, url] of [
        ['POST', `/rooms/${roomKey}/visits`],
        ['PUT', `/rooms/${roomKey}/cheer`],
        ['GET', `/rooms/${roomKey}/guestbook`],
        ['POST', `/rooms/${roomKey}/guestbook`],
      ] as const) {
        // 쓰는 요청은 맞는 글이라 방이 없어서 404다
        const res = await call(method, url, token, { body: '안녕' });
        expect(res.statusCode, `${method} ${url}`).toBe(404);
        expect(res.json()).toEqual({ error: 'not-found' });
      }
    }
    expect(await rows()).toEqual([]);
  });

  it('방 주인이나 구경한 회원이 탈퇴하면 그 방문 기록이 같이 지워진다', async () => {
    const owner = await member();
    const visitor = await member();
    await neighbor(0, owner);
    await neighbor(0, owner, visitor);
    await cheer();
    await cheer(0, await session(visitor));
    expect(await rows()).toHaveLength(2);

    expect((await call('DELETE', '/me')).statusCode).toBe(204);
    expect(await rows()).toMatchObject([
      { ownerId: owner, visitorId: visitor },
    ]);
    await users.delete({ id: owner });
    expect(await rows()).toEqual([]);
  });
});
