// 실제 MySQL로 웹 체험판의 「체험해 보기」가 방문자만의 체험 마을(저마다 꾸민 방의 시연 이웃과 2주치 기록)을 만들고, 마을끼리·실제 회원과
// 서로 만나지 않으며, 7일 지난 마을을 지우고, 설정과 횟수 제한을 지키는 것을 확인한다
import { ConfigService } from '@nestjs/config';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import {
  type Avatar,
  BUILDING_NEIGHBORS,
  DEFAULT_AVATARS,
  DEFAULT_ROOM_STYLE,
  type RoomStyle,
} from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
import { DataSource, In, type Repository } from 'typeorm';
import {
  afterAll,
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
import {
  DEMO_VILLAGE_MS,
  DemoVillage,
} from '../src/demo/demo-village.entity.js';
import { DEMO_DAILY_VILLAGES } from '../src/demo/demo.service.js';
import { FRIEND_SECRET_LINE, VISITOR_TODOS } from '../src/demo/village-plan.js';
import { Report } from '../src/reports/report.entity.js';
import { UserRoomStyle } from '../src/rooms/user-room-style.entity.js';
import { UserRoomUnlock } from '../src/rooms/user-room-unlock.entity.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { UserSuspension } from '../src/users/user-suspension.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

const CAT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'cat' };
const DAY_MS = 24 * 60 * 60_000;

describe('체험 마을', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let villages: Repository<DemoVillage>;
  // 테스트가 켜고 끄는 DEMO_ENABLED(e2e 설정은 켜 둔다)
  let demoEnabled = true;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';

  function start(payload: object = { timeZone: 'Asia/Seoul' }) {
    return app.inject({
      method: 'POST',
      url: '/demo/sessions',
      payload,
      remoteAddress: client,
    });
  }

  function call(
    method: 'GET' | 'PUT' | 'POST',
    url: string,
    token: string,
    payload?: unknown,
  ) {
    return app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      remoteAddress: client,
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  }

  // 「체험해 보기」 뒤 앱의 가입 단계(모습 → 이용 규칙 → 닉네임 → 하루 시각)를 밟은 방문자의 토큰
  async function visitor(nickname = '나비'): Promise<string> {
    const res = await start();
    expect(res.statusCode).toBe(200);
    const { token } = res.json<{ token: string }>();
    for (const [url, body] of [
      ['/me/avatar', CAT_GIRL],
      ['/me/rules-agreement', { version: RULES_VERSION }],
      ['/me/nickname', { nickname }],
      ['/me/day-settings', { dayStartHour: 0, timeZone: 'Asia/Seoul' }],
    ] as const)
      expect((await call('PUT', url, token, body)).statusCode, url).toBe(204);
    return token;
  }

  // 실제 회원(마을 없음). 모습·닉네임이 있어 건물 후보다
  async function realMember(nickname: string) {
    const now = new Date();
    const roomKey = newRoomKey();
    const handle = newHandle();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      lastLoginAt: now,
      nickname,
      roomKey,
      handle,
    });
    const id = identifiers[0].id as number;
    await db.getRepository(UserAvatar).insert({
      userId: id,
      ...CAT_GIRL,
      createdAt: now,
      updatedAt: now,
    });
    const token = newToken();
    await db
      .getRepository(UserSession)
      .insert({ tokenHash: hashToken(token), userId: id, createdAt: now });
    return { id, roomKey, handle, token };
  }

  // 방문자 마을의 시연 이웃 하나(이미 친구인 이웃은 건물에 없으므로 그 밖의 아무나)
  async function botOf(token: string) {
    const me = await call('GET', '/me', token);
    const { id } = me.json<{ id: number }>();
    const { villageId } = await users.findOneByOrFail({ id });
    const bot = await users.findOneByOrFail({
      villageId: villageId ?? undefined,
      nickname: '감자칩',
    });
    return bot;
  }

  // 모든 마을의 만든 때를 바꾼다
  async function setVillageTimes(createdAt: Date) {
    await db
      .createQueryBuilder()
      .update(DemoVillage)
      .set({ createdAt })
      .execute();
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
    villages = db.getRepository(DemoVillage);
    const config = app.get(ConfigService);
    const get = config.get.bind(config) as (key: string, o?: object) => unknown;
    vi.spyOn(config, 'get').mockImplementation(((key: string, o?: object) =>
      key === 'DEMO_ENABLED' ? demoEnabled : get(key, o)) as never);
  });

  beforeEach(async () => {
    demoEnabled = true;
    client = `203.0.113.${nextClient++}`;
    // 신고·정지 기록은 회원이 지워져도 남으므로 따로 비운다. 마을을 지우면 그 회원이 같이 지워진다
    await db.createQueryBuilder().delete().from(Report).execute();
    await db.createQueryBuilder().delete().from(UserSuspension).execute();
    await db.createQueryBuilder().delete().from(DemoVillage).execute();
    await db.createQueryBuilder().delete().from(User).execute();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('토큰을 저장하지 않게 주고, 방문자는 가입 단계 전이며 마을이 지워지는 때를 받는다', async () => {
    const before = Date.now();
    const res = await start();
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const { token } = res.json<{ token: string }>();

    const me = await call('GET', '/me', token);
    expect(me.statusCode).toBe(200);
    const body = me.json<{
      avatar: unknown;
      nickname: unknown;
      dayStartHour: unknown;
      friends: boolean;
      demo: { expiresAt: string };
    }>();
    expect(body).toMatchObject({
      avatar: null,
      nickname: null,
      dayStartHour: null,
      friends: true,
    });
    const expiresAt = Date.parse(body.demo.expiresAt);
    expect(expiresAt).toBeGreaterThanOrEqual(before + DEMO_VILLAGE_MS);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + DEMO_VILLAGE_MS);
    expect(await villages.count()).toBe(1);
    // 체험 회원에게는 구글 계정이 없다
    expect(await db.query('SELECT 1 FROM user_identities')).toEqual([]);
  });

  it('가입 단계를 마치면 건물이 시연 이웃으로 차고, 방·방명록·소식·친구에 2주치 기록이 있다', async () => {
    const token = await visitor();

    const building = await call('GET', '/me/neighbors', token);
    expect(building.statusCode).toBe(200);
    const { neighbors } = building.json<{
      neighbors: ({ lit: boolean } | null)[];
    }>();
    expect(neighbors).toHaveLength(BUILDING_NEIGHBORS);
    expect(neighbors.every((window) => window !== null)).toBe(true);
    expect(neighbors.some((window) => window?.lit)).toBe(true);

    const room = await call('GET', '/me/room', token);
    expect(room.json()).toMatchObject({
      stars: 30,
      news: true,
      guestbook: true,
      friends: true,
    });
    expect(
      room
        .json<{ items: { kind: string; days: number }[] }>()
        .items.map(({ kind, days }) => [kind, days])
        .sort(),
    ).toEqual([
      ['pot', 14],
      ['shelf', 10],
      ['shoes', 6],
    ]);

    const guestbook = await call('GET', '/me/guestbook', token);
    const entries = guestbook.json<{
      entries: { body: string; secret: boolean }[];
    }>().entries;
    expect(entries).toHaveLength(5);
    expect(entries.filter((e) => e.secret)).toEqual([
      expect.objectContaining({ body: FRIEND_SECRET_LINE }),
    ]);

    const news = await call('GET', '/me/news', token);
    const days = news.json<{ days: { cheers: unknown[] }[] }>().days;
    expect(days.length).toBeGreaterThan(0);
    expect(days.some((day) => day.cheers.length > 0)).toBe(true);

    const friends = await call('GET', '/me/friends', token);
    expect(friends.json()).toMatchObject({
      friends: [expect.objectContaining({ nickname: expect.any(String) })],
      received: [expect.objectContaining({ nickname: expect.any(String) })],
      sent: [],
    });
  });

  it('하루가 바뀐 지 30분 안에 만든 마을도 미리 채운 별과 자란 날이 같다', async () => {
    // 서울 0시 10분. 미리 채운 기록의 체크한 때(그날 지금 시각의 30분 전)가 전날 밤이 되어도 그날 체크로 센다
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-17T15:10:00Z'));
      const token = await visitor();
      const room = (await call('GET', '/me/room', token)).json<{
        stars: number;
        balance: number;
        items: { kind: string; days: number }[];
      }>();
      expect(room).toMatchObject({ stars: 30, balance: 30 });
      expect(room.items.map(({ kind, days }) => [kind, days]).sort()).toEqual([
        ['pot', 14],
        ['shelf', 10],
        ['shoes', 6],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('시연 이웃은 저마다 다르게 꾸민 방이라 구경하면 그 방이 보이고, 방문자의 방은 꾸미지 않은 방이다', async () => {
    const token = await visitor();
    expect((await call('GET', '/me/room', token)).json()).toMatchObject({
      style: DEFAULT_ROOM_STYLE,
    });

    const { id } = (await call('GET', '/me', token)).json<{ id: number }>();
    const { villageId } = await users.findOneByOrFail({ id });
    const members = await users.findBy({ villageId: villageId ?? undefined });
    const rows = await db
      .getRepository(UserRoomStyle)
      .findBy({ userId: In(members.map((m) => m.id)) });
    // 방문자 말고 모두(시연 이웃) 꾸민 방이 있고 서로 다르다
    expect(rows.map((row) => row.userId).sort()).toEqual(
      members
        .map((m) => m.id)
        .filter((memberId) => memberId !== id)
        .sort(),
    );
    const styleOf = (row: UserRoomStyle): RoomStyle => ({
      wall: row.wall,
      pattern: row.pattern,
      floor: row.floor,
      rug: row.rug,
      curtain: row.curtain,
    });
    expect(new Set(rows.map((row) => JSON.stringify(styleOf(row)))).size).toBe(
      rows.length,
    );

    const bot = await botOf(token);
    const visit = await call('POST', `/rooms/${bot.roomKey}/visits`, token);
    expect(visit.statusCode).toBe(200);
    const style = visit.json<{ style: RoomStyle }>().style;
    expect(style).toEqual(
      styleOf(rows.find((row) => row.userId === bot.id) as UserRoomStyle),
    );
    expect(style.wall).not.toBe(DEFAULT_ROOM_STYLE.wall);
  });

  it('방문자는 산 아이템 없이 시작하고, 미리 채운 별로 아이템을 사서 꾸민다', async () => {
    const token = await visitor();
    const before = (await call('GET', '/me/room', token)).json<{
      stars: number;
      balance: number;
      unlocks: unknown[];
    }>();
    expect(before.unlocks).toEqual([]);
    expect(before.balance).toBe(before.stars);
    expect(
      (
        await call('POST', '/me/room-style/unlocks', token, {
          part: 'wall',
          name: 'mint',
        })
      ).statusCode,
    ).toBe(204);
    const style = { ...DEFAULT_ROOM_STYLE, wall: 'mint' };
    expect((await call('PUT', '/me/room-style', token, style)).statusCode).toBe(
      204,
    );
    expect((await call('GET', '/me/room', token)).json()).toMatchObject({
      stars: before.stars,
      balance: before.stars - 3,
      unlocks: [{ part: 'wall', name: 'mint' }],
      style,
    });
    // 시연 이웃은 아이템을 사지 않고 꾸민 방만 있다
    expect(await db.getRepository(UserRoomUnlock).count()).toBe(1);
  });

  it('방문자의 할 일 제목이 미리 채워져 있다', async () => {
    const token = await visitor();
    const { id } = (await call('GET', '/me', token)).json<{ id: number }>();
    const titles = await db.query<{ title: string }[]>(
      'SELECT title FROM todos WHERE user_id = ? ORDER BY id',
      [id],
    );
    expect(titles.map(({ title }) => title)).toEqual(
      Object.values(VISITOR_TODOS),
    );
  });

  it('마을끼리, 마을과 실제 회원은 건물·핸들·방 열쇠·차단으로 서로 만나지 않는다', async () => {
    const real = await realMember('진짜');
    const mine = await visitor('나비');
    const other = await visitor('다른나비');
    const bot = await botOf(other);
    const meOther = await users.findOneByOrFail({ nickname: '다른나비' });

    // 실제 회원의 건물에는 체험 마을 회원이 없다
    const realBuilding = await call('GET', '/me/neighbors', real.token);
    expect(
      realBuilding
        .json<{ neighbors: unknown[] }>()
        .neighbors.every((window) => window === null),
    ).toBe(true);

    for (const [token, target] of [
      [mine, { handle: real.handle, roomKey: real.roomKey }],
      [mine, { handle: bot.handle, roomKey: bot.roomKey }],
      [mine, { handle: meOther.handle, roomKey: meOther.roomKey }],
      [real.token, { handle: bot.handle, roomKey: bot.roomKey }],
    ] as const) {
      expect(
        (await call('GET', `/handles/${target.handle}`, token)).statusCode,
      ).toBe(404);
      expect(
        (await call('POST', `/rooms/${target.roomKey}/visits`, token))
          .statusCode,
      ).toBe(404);
      expect(
        (await call('POST', '/me/blocks', token, { roomKey: target.roomKey }))
          .statusCode,
      ).toBe(404);
    }

    // 다른 마을의 방명록 글 번호로도 그 글쓴이를 가리키지 못한다
    const otherEntry = await db.query<{ id: number }[]>(
      'SELECT id FROM guestbook_entries WHERE owner_id = ? AND secret = 0 LIMIT 1',
      [meOther.id],
    );
    expect(
      (
        await call('POST', '/me/blocks', mine, {
          guestbookEntryId: otherEntry[0].id,
        })
      ).statusCode,
    ).toBe(404);

    // 같은 마을의 시연 이웃은 핸들·열쇠로 찾는다
    const sameBot = await botOf(mine);
    expect(
      (await call('GET', `/handles/${sameBot.handle}`, mine)).statusCode,
    ).toBe(200);
    expect(
      (await call('POST', `/rooms/${sameBot.roomKey}/visits`, mine)).statusCode,
    ).toBe(200);
  });

  it('체험 회원의 신고는 대상을 확인한 뒤 남기지 않는다', async () => {
    const token = await visitor();
    const bot = await botOf(token);
    const res = await call('POST', '/me/reports', token, {
      roomKey: bot.roomKey,
      reason: 'spam',
    });
    expect(res.statusCode).toBe(204);
    expect(await db.getRepository(Report).count()).toBe(0);
    // 없는 대상은 실제 회원처럼 404다
    const missing = await call('POST', '/me/reports', token, {
      roomKey: 'AAAAAAAAAAAAAAAA',
      reason: 'spam',
    });
    expect(missing.statusCode).toBe(404);
  });

  it('7일 지난 마을의 방문자가 내 정보를 받으면 그 마을을 지우고 401이다', async () => {
    const token = await visitor();
    await setVillageTimes(new Date(Date.now() - DEMO_VILLAGE_MS - 1000));
    const res = await call('GET', '/me', token);
    expect(res.statusCode).toBe(401);
    expect(await villages.count()).toBe(0);
    expect(await users.count()).toBe(0);
  });

  it('새 마을을 만들 때 7일 지난 마을을 지우고, 실제 회원은 그대로 둔다', async () => {
    const real = await realMember('진짜');
    await visitor();
    await setVillageTimes(new Date(Date.now() - DEMO_VILLAGE_MS - 1000));
    client = `203.0.113.${nextClient++}`;
    expect((await start()).statusCode).toBe(200);
    expect(await villages.count()).toBe(1);
    expect(await users.existsBy({ id: real.id })).toBe(true);
  });

  it('모르는 시간대는 400이고 마을을 만들지 않는다', async () => {
    for (const payload of [
      {},
      { timeZone: '' },
      { timeZone: 'Mars/Base' },
      { timeZone: 9 },
    ])
      expect((await start(payload)).statusCode, JSON.stringify(payload)).toBe(
        400,
      );
    expect(await villages.count()).toBe(0);
  });

  it('설정이 꺼져 있으면 404다', async () => {
    demoEnabled = false;
    expect((await start()).statusCode).toBe(404);
    expect(await villages.count()).toBe(0);
  });

  it('24시간 동안 만든 마을이 한도에 차면 429 demo-busy다', async () => {
    const now = new Date();
    await villages.insert(
      Array.from({ length: DEMO_DAILY_VILLAGES }, (_, i) => ({
        createdAt: new Date(now.getTime() - i * 60_000),
      })),
    );
    const res = await start();
    expect(res.statusCode).toBe(429);
    expect(res.json()).toMatchObject({ error: 'demo-busy' });
    // 하루가 지난 마을은 세지 않는다
    await setVillageTimes(new Date(now.getTime() - DAY_MS - 1000));
    expect((await start()).statusCode).toBe(200);
  });

  it('IP 하나는 1시간에 10번까지 만든다', async () => {
    for (let i = 0; i < 10; i++) expect((await start()).statusCode).toBe(200);
    expect((await start()).statusCode).toBe(429);
    expect(await villages.count()).toBe(10);
  });
});
