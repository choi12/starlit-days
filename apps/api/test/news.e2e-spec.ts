// 실제 MySQL로 방 주인이 받은 소식이 방 주인의 하루로 30일 동안 날마다 모이는지(놀러 온 이웃 수, 받은 방명록 글 수, 응원한 이웃의 모습),
// 본 시각을 남기면 내 방의 새 소식 표시가 꺼지고 그 뒤 소식에 다시 켜지는지, 이웃 방을 구경할 때 지난 방문 기록·방명록 글이 지워지는지 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { type Avatar, DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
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
import { GuestbookEntry } from '../src/guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../src/neighbors/room-visit.entity.js';
import { UserNeighbor } from '../src/neighbors/user-neighbor.entity.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserRuleAgreement } from '../src/users/user-rule-agreement.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시. 로스앤젤레스는 2026-11-17 저녁 7시다
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const MINUTE_MS = 60_000;

// 응원한 이웃을 모습으로 구별한다
const CAT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'cat' };
const DOG_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'dog' };
const RABBIT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'rabbit' };
const BEAR_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'bear' };

// 소식에 보이는 응원한 이웃(id는 그 방문 줄 번호, roomKey는 그 이웃의 방 열쇠). 회원은 따로 정하지 않으면 닉네임이 「이웃」이다
const by = (
  avatar: Avatar,
  nickname: string | null = '이웃',
  roomKey: unknown = expect.stringMatching(/^[A-Za-z0-9_-]{16}$/),
) => ({
  id: expect.any(Number),
  avatar,
  nickname,
  roomKey,
});

type MemberOptions = {
  avatar?: Avatar;
  nickname?: string | null;
  timeZone?: string | null;
  dayStartHour?: number | null;
};

type NewsBody = {
  today: string;
  days: {
    day: string;
    visitors: number;
    guestbook: number;
    cheers: {
      id: number;
      avatar: Avatar;
      nickname: string | null;
      roomKey: string;
    }[];
  }[];
  latest: string | null;
};

describe('소식', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let visits: Repository<RoomVisit>;
  let entries: Repository<GuestbookEntry>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 방 주인과 그 세션 토큰
  let me = 0;
  let token = '';

  function call(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    { as = token, body }: { as?: string; body?: unknown } = {},
  ) {
    return app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${as}` },
      remoteAddress: client,
      ...(body === undefined ? {} : { payload: body as object }),
    });
  }

  // 모습이 있는 회원을 바로 만든다. 기본은 닉네임이 「이웃」이고 서울 자정에 하루가 바뀌며 지금 판의 이용 규칙에 동의한 회원이다
  async function member({
    avatar = BEAR_BOY,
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
      ...avatar,
      createdAt: now,
      updatedAt: now,
    });
    await db
      .getRepository(UserRuleAgreement)
      .insert({ userId: id, version: RULES_VERSION, agreedAt: now });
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

  // 나를 건물 0번 칸 이웃으로 둔 이웃 회원과 그 세션 토큰
  async function visitor(
    avatar?: Avatar,
    nickname?: string | null,
  ): Promise<[number, string]> {
    const id = await member({ avatar, nickname });
    await db.getRepository(UserNeighbor).insert({
      userId: id,
      slot: 0,
      neighborId: me,
      createdAt: new Date(),
    });
    return [id, await session(id)];
  }

  async function visit(as: string): Promise<void> {
    const res = await call('POST', '/me/neighbors/0/visits', { as });
    expect(res.statusCode).toBe(200);
  }

  async function cheer(as: string): Promise<void> {
    const res = await call('PUT', '/me/neighbors/0/cheer', { as });
    expect(res.statusCode).toBe(204);
  }

  // 방명록에 글을 남기고 그 글 번호를 돌려준다
  async function write(as: string, body = '안녕'): Promise<number> {
    const res = await call('POST', '/me/neighbors/0/guestbook', {
      as,
      body: { body },
    });
    expect(res.statusCode).toBe(201);
    return res.json<{ id: number }>().id;
  }

  async function remove(id: number, as = token): Promise<void> {
    const res = await call('DELETE', `/guestbook-entries/${id}`, { as });
    expect(res.statusCode).toBe(204);
  }

  async function news(as = token): Promise<NewsBody> {
    const res = await call('GET', '/me/news', { as });
    expect(res.statusCode).toBe(200);
    return res.json<NewsBody>();
  }

  async function seen(latest: string, as = token): Promise<void> {
    const res = await call('PUT', '/me/news/seen', { as, body: { latest } });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
  }

  async function unseen(as = token): Promise<boolean> {
    const res = await call('GET', '/me/room', { as });
    expect(res.statusCode).toBe(200);
    return res.json<{ news: boolean }>().news;
  }

  // 날짜를 정해 방문 기록을 바로 넣는다
  async function record(
    ownerId: number,
    visitorId: number,
    day: string,
    cheered = false,
  ): Promise<void> {
    const at = new Date(`${day}T03:00:00Z`);
    await visits.insert({
      ownerId,
      day,
      visitorId,
      visitedAt: at,
      cheeredAt: cheered ? at : null,
    });
  }

  const later = (minutes: number) =>
    vi.setSystemTime(new Date(Date.now() + minutes * MINUTE_MS));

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
    entries = db.getRepository(GuestbookEntry);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 모습·세션·이웃 목록·방문 기록이 외래 키로 같이 지워진다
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

  it('로그인하지 않으면 두 요청 모두 401이다', async () => {
    for (const [method, url] of [
      ['GET', '/me/news'],
      ['PUT', '/me/news/seen'],
    ] as const) {
      const res = await call(method, url, {
        as: 'not-a-session',
        body: { latest: WED_NOON.toISOString() },
      });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
  });

  it('소식이 없으면 빈 목록이고 새 소식 표시도 없으며, 응답을 저장하지 않게 한다', async () => {
    const res = await call('GET', '/me/news');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ today: '2026-11-18', days: [], latest: null });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(await unseen()).toBe(false);
  });

  it('하루 시각을 고르지 않은 회원은 소식 목록이 409이고 새 소식 표시는 없다', async () => {
    const id = await member({ timeZone: null, dayStartHour: null });
    const as = await session(id);
    await record(id, me, '2026-11-18', true);
    const res = await call('GET', '/me/news', { as });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'day-settings-required' });
    expect(await unseen(as)).toBe(false);
  });

  it('놀러 온 이웃은 하루에 한 번만 세고, 응원한 이웃의 모습·닉네임·방 열쇠만 늦게 응원한 순으로 보이며, 회원 번호는 주지 않는다', async () => {
    const [catId, catGirl] = await visitor(CAT_GIRL);
    const [, dogBoy] = await visitor(DOG_BOY);
    const [rabbitId, rabbitGirl] = await visitor(RABBIT_GIRL);
    const key = async (id: number) =>
      (await users.findOneByOrFail({ id })).roomKey;

    await visit(catGirl);
    later(1);
    await cheer(catGirl);
    later(1);
    await visit(dogBoy);
    await visit(dogBoy);
    later(1);
    await visit(rabbitGirl);
    later(1);
    await cheer(rabbitGirl);
    const lastCheer = new Date();
    later(1);
    // 같은 날 다시 와도 처음 온 때 그대로라 가장 늦은 소식이 바뀌지 않는다
    await visit(catGirl);

    const res = await call('GET', '/me/news');
    expect(res.json()).toEqual({
      today: '2026-11-18',
      days: [
        {
          day: '2026-11-18',
          visitors: 3,
          guestbook: 0,
          cheers: [
            by(RABBIT_GIRL, '이웃', await key(rabbitId)),
            by(CAT_GIRL, '이웃', await key(catId)),
          ],
        },
      ],
      latest: lastCheer.toISOString(),
    });
  });

  it('응원한 이웃의 닉네임은 읽는 때의 것이고, 아직 짓지 않았으면 null이다', async () => {
    const [catId, catGirl] = await visitor(CAT_GIRL, '나비');
    const [, dogBoy] = await visitor(DOG_BOY, null);
    await cheer(catGirl);
    later(1);
    await cheer(dogBoy);
    await users.update({ id: catId }, { nickname: '고양이' });
    expect((await news()).days[0].cheers).toEqual([
      by(DOG_BOY, null),
      by(CAT_GIRL, '고양이'),
    ]);
  });

  it('소식은 방 주인의 하루로 묶어 최근 날부터 오늘 − 29일까지만 보인다', async () => {
    // 로스앤젤레스 회원의 오늘은 2026-11-17이다
    const owner = await member({ timeZone: 'America/Los_Angeles' });
    const as = await session(owner);
    const a = await member({ avatar: CAT_GIRL });
    const b = await member({ avatar: DOG_BOY });
    await record(owner, a, '2026-10-18', true);
    await record(owner, a, '2026-10-19', true);
    await record(owner, b, '2026-10-19');
    await record(owner, a, '2026-11-16');
    await record(owner, b, '2026-11-16', true);
    // 서울의 오늘이라 로스앤젤레스 회원에게는 아직 오지 않은 날이지만 목록에서 빼지 않는다
    await record(owner, a, '2026-11-18');

    const body = await news(as);
    expect(body.today).toBe('2026-11-17');
    expect(body.days).toEqual([
      { day: '2026-11-18', visitors: 1, guestbook: 0, cheers: [] },
      { day: '2026-11-16', visitors: 2, guestbook: 0, cheers: [by(DOG_BOY)] },
      { day: '2026-10-19', visitors: 2, guestbook: 0, cheers: [by(CAT_GIRL)] },
    ]);
    expect(body.latest).toBe('2026-11-18T03:00:00.000Z');
  });

  it('남긴 본 시각보다 늦은 방문이나 응원이 있으면 새 소식 표시가 켜진다', async () => {
    const [, catGirl] = await visitor(CAT_GIRL);
    const [, dogBoy] = await visitor(DOG_BOY);

    await visit(catGirl);
    expect(await unseen()).toBe(true);
    await seen((await news()).latest!);
    expect(await unseen()).toBe(false);

    // 다녀간 이웃이 나중에 응원해도 새 소식이다
    later(5);
    await cheer(catGirl);
    expect(await unseen()).toBe(true);
    await seen((await news()).latest!);
    expect(await unseen()).toBe(false);

    later(5);
    await visit(dogBoy);
    expect(await unseen()).toBe(true);
  });

  it('목록을 받은 뒤 들어온 응원은 그 목록으로 본 시각을 남겨도 새 소식으로 남는다', async () => {
    const [, catGirl] = await visitor(CAT_GIRL);
    const [, dogBoy] = await visitor(DOG_BOY);
    await visit(catGirl);
    const { latest } = await news();

    later(1);
    await cheer(dogBoy);
    await seen(latest!);
    expect(await unseen()).toBe(true);
  });

  it('본 시각은 앞으로 돌아가지 않고, 지금보다 늦은 값은 지금으로 남는다', async () => {
    const [, catGirl] = await visitor(CAT_GIRL);
    await visit(catGirl);
    const { latest } = await news();
    await seen(latest!);

    await seen('2026-11-01T00:00:00Z');
    expect(await unseen()).toBe(false);
    expect((await users.findOneByOrFail({ id: me })).newsSeenAt).toEqual(
      WED_NOON,
    );

    later(1);
    const now = new Date();
    await seen('2027-01-01T00:00:00.000Z');
    expect((await users.findOneByOrFail({ id: me })).newsSeenAt).toEqual(now);
    // 지금 뒤에 온 응원은 새 소식이다
    later(1);
    await cheer(catGirl);
    expect(await unseen()).toBe(true);
  });

  it('본 시각이 ISO 8601 시각이 아니면 400이고 남기지 않는다', async () => {
    for (const body of [
      {},
      { latest: null },
      { latest: 1763434800000 },
      { latest: '2026-11-18' },
      { latest: 'yesterday' },
    ]) {
      const res = await call('PUT', '/me/news/seen', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect((await users.findOneByOrFail({ id: me })).newsSeenAt).toBeNull();
  });

  it('30일보다 지난 방문만으로는 새 소식 표시가 켜지지 않는다', async () => {
    const a = await member({ avatar: CAT_GIRL });
    await record(me, a, '2026-10-19', true);
    expect(await unseen()).toBe(false);
    await record(me, a, '2026-10-20', true);
    expect(await unseen()).toBe(true);
  });

  it('응원한 이웃이 탈퇴하면 그 응원과 방문이 소식에서 빠진다', async () => {
    const [catId, catGirl] = await visitor(CAT_GIRL);
    const [, dogBoy] = await visitor(DOG_BOY);
    await cheer(catGirl);
    await cheer(dogBoy);
    await users.delete({ id: catId });
    expect((await news()).days).toEqual([
      { day: '2026-11-18', visitors: 1, guestbook: 0, cheers: [by(DOG_BOY)] },
    ]);
  });

  it('방명록 글 수는 그날 받은 글(지운 글 빼고)이고, 글을 남긴 이웃은 놀러 온 이웃으로 세며, 가장 늦은 소식에 글 시각은 들어가지 않는다', async () => {
    const [, catGirl] = await visitor(CAT_GIRL);
    const [, dogBoy] = await visitor(DOG_BOY);
    // 구경하지 않고 바로 글만 남겨도 그날 놀러 온 이웃이다
    await write(catGirl);
    later(1);
    await write(catGirl);
    later(1);
    const removed = await write(dogBoy);
    later(1);
    await cheer(dogBoy);
    const lastCheer = new Date();
    later(1);
    await write(catGirl);
    later(1);
    await write(dogBoy);
    await remove(removed);

    const body = await news();
    expect(body.days).toEqual([
      {
        day: '2026-11-18',
        visitors: 2,
        guestbook: 4,
        cheers: [by(DOG_BOY)],
      },
    ]);
    expect(body.latest).toBe(lastCheer.toISOString());
  });

  it('새 방명록 글로는 새 소식 표시가 켜지지 않고, 그날 처음 온 이웃이 글을 남기면 방문으로 켜진다', async () => {
    const [, catGirl] = await visitor(CAT_GIRL);
    const [, dogBoy] = await visitor(DOG_BOY);
    await visit(catGirl);
    await seen((await news()).latest!);

    later(1);
    await write(catGirl);
    expect(await unseen()).toBe(false);

    later(1);
    await write(dogBoy);
    expect(await unseen()).toBe(true);
  });

  it('30일보다 지난 방명록 글은 소식에 세지 않고 새 소식 표시도 켜지 않는다', async () => {
    const a = await member({ avatar: CAT_GIRL });
    await record(me, a, '2026-10-19');
    await entries.insert({
      ownerId: me,
      writerId: a,
      day: '2026-10-19',
      body: '안녕',
      createdAt: WED_NOON,
    });
    expect(await news()).toEqual({
      today: '2026-11-18',
      days: [],
      latest: null,
    });
    expect(await unseen()).toBe(false);
  });

  it('이웃 방을 구경하면 누구의 소식 목록에도 보이지 않는 UTC 날짜 − 30일보다 앞선 방문 기록·방명록 글을 지운다', async () => {
    // UTC−12 회원의 오늘은 2026-11-17이라 2026-10-19까지 보인다
    const far = await member({ timeZone: 'Etc/GMT+12', dayStartHour: 6 });
    const a = await member();
    await record(far, a, '2026-10-18', true);
    await record(far, a, '2026-10-19', true);
    await record(me, a, '2026-10-18');
    for (const day of ['2026-10-18', '2026-10-19'])
      await entries.insert({
        ownerId: far,
        writerId: a,
        day,
        body: day,
        createdAt: new Date(`${day}T03:00:00Z`),
      });
    const [, catGirl] = await visitor(CAT_GIRL);

    await visit(catGirl);
    const left = await visits.find({ order: { ownerId: 'ASC', day: 'ASC' } });
    expect(left.map(({ ownerId, day }) => [ownerId, day])).toEqual([
      [me, '2026-11-18'],
      [far, '2026-10-19'],
    ]);
    expect((await entries.find()).map(({ body }) => body)).toEqual([
      '2026-10-19',
    ]);
    expect((await news(await session(far))).days).toEqual([
      { day: '2026-10-19', visitors: 1, guestbook: 1, cheers: [by(BEAR_BOY)] },
    ]);
  });
});
