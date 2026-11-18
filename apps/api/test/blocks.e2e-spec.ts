// 실제 MySQL로 앱이 보여 준 자리(건물 칸, 방 열쇠, 방명록 글, 소식의 응원)로만 회원을 차단하는지, 차단하면 어느 방향이든 서로의 건물·방에서 빠지고
// 방 주인의 방명록과 소식에서 상대의 글·방문·응원이 빠지는지(다른 이웃 방명록의 글은 그대로), 풀면 돌아오는지, 차단 목록과 풀기를 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { type Avatar, DEFAULT_AVATARS } from '@starlit-days/pixel-art';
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
import { UserBlock } from '../src/blocks/user-block.entity.js';
import { hashToken, newToken } from '../src/common/tokens.js';
import { GuestbookEntry } from '../src/guestbook/guestbook-entry.entity.js';
import { RoomVisit } from '../src/neighbors/room-visit.entity.js';
import { UserNeighbor } from '../src/neighbors/user-neighbor.entity.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

// 2026-11-18(수) 서울 낮 12시
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const TODAY = '2026-11-18';
const MINUTE_MS = 60_000;

// 회원을 모습으로 구별한다
const CAT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'cat' };
const DOG_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'dog' };
const BEAR_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'bear' };
const RABBIT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'rabbit' };

type BlockBody = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  blockedAt: string;
};

type NewsBody = {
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

describe('차단', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let blocks: Repository<UserBlock>;
  let entries: Repository<GuestbookEntry>;
  let visits: Repository<RoomVisit>;
  let neighbors: Repository<UserNeighbor>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 나(나비)와 이웃 둘(곰돌이·멍멍)과 세션 토큰. 내 건물 0번 칸에 곰돌이, 1번 칸에 멍멍이 산다
  let me = 0;
  let token = '';
  let bear = 0;
  let bearToken = '';
  let dog = 0;
  let dogToken = '';

  function call(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    { as = token, body }: { as?: string; body?: unknown } = {},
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

  // 모습·닉네임이 있고 지금 가입했으며 서울 자정에 하루가 바뀌는 회원(이웃 후보)
  async function member(avatar: Avatar, nickname: string): Promise<number> {
    const now = new Date();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: now,
      timeZone: 'Asia/Seoul',
      dayStartHour: 0,
      nickname,
    });
    const id = identifiers[0].id as number;
    await db.getRepository(UserAvatar).insert({
      userId: id,
      ...avatar,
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
  async function neighbor(userId: number, slot: number, neighborId: number) {
    await neighbors.insert({ userId, slot, neighborId, createdAt: new Date() });
  }

  // 오늘 쓴 방명록 글을 바로 넣고 글 번호를 돌려준다
  async function record(
    ownerId: number,
    writerId: number,
    body: string | null = '안녕',
    secret = false,
  ): Promise<number> {
    const { identifiers } = await entries.insert({
      ownerId,
      writerId,
      day: TODAY,
      body,
      secret,
      createdAt: new Date(),
    });
    return identifiers[0].id as number;
  }

  // 오늘 방문(응원)한 줄을 바로 넣고 줄 번호를 돌려준다
  async function visited(
    ownerId: number,
    visitorId: number,
    cheered = false,
  ): Promise<number> {
    const now = new Date();
    const { identifiers } = await visits.insert({
      ownerId,
      day: TODAY,
      visitorId,
      visitedAt: now,
      cheeredAt: cheered ? now : null,
    });
    return identifiers[0].id as number;
  }

  async function block(body: unknown, as = token): Promise<void> {
    const res = await call('POST', '/me/blocks', { as, body });
    expect(res.statusCode, res.body).toBe(204);
    expect(res.body).toBe('');
  }

  async function list(as = token): Promise<BlockBody[]> {
    const res = await call('GET', '/me/blocks', { as });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<{ blocks: BlockBody[] }>().blocks;
  }

  // 그 회원의 방 열쇠
  async function key(userId: number): Promise<string> {
    return (await users.findOneByOrFail({ id: userId })).roomKey;
  }

  // 차단한 사람 → 차단당한 사람
  const pairs = async () =>
    (await blocks.find({ order: { id: 'ASC' } })).map(
      (b) => `${b.blockerId}→${b.blockedId}`,
    );

  // 방명록 목록의 글
  async function guestbook(url: string, as = token): Promise<string[]> {
    const res = await call('GET', url, { as });
    expect(res.statusCode, res.body).toBe(200);
    return res
      .json<{ entries: { body: string }[] }>()
      .entries.map((e) => e.body);
  }

  async function news(as = token): Promise<NewsBody> {
    const res = await call('GET', '/me/news', { as });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<NewsBody>();
  }

  // 내 방 응답의 새 소식·새 방명록 글 표시
  async function dots(
    as = token,
  ): Promise<{ news: boolean; guestbook: boolean }> {
    const res = await call('GET', '/me/room', { as });
    expect(res.statusCode, res.body).toBe(200);
    const { news: n, guestbook: g } = res.json<{
      news: boolean;
      guestbook: boolean;
    }>();
    return { news: n, guestbook: g };
  }

  // 건물의 이웃 칸 가운데 이웃이 사는 칸 번호와, 표에 남은 그 칸의 이웃
  async function building(userId: number, as: string) {
    const res = await call('GET', '/me/neighbors', { as });
    expect(res.statusCode, res.body).toBe(200);
    const rows = await neighbors.find({
      where: { userId },
      order: { slot: 'ASC' },
    });
    return rows.map((r) => [r.slot, r.neighborId]);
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
    blocks = db.getRepository(UserBlock);
    entries = db.getRepository(GuestbookEntry);
    visits = db.getRepository(RoomVisit);
    neighbors = db.getRepository(UserNeighbor);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 모습·세션·이웃 목록·방문 기록·방명록·차단이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    me = await member(CAT_GIRL, '나비');
    token = await session(me);
    bear = await member(BEAR_BOY, '곰돌이');
    bearToken = await session(bear);
    dog = await member(DOG_BOY, '멍멍');
    dogToken = await session(dog);
    await neighbor(me, 0, bear);
    await neighbor(me, 1, dog);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 모든 요청이 401이다', async () => {
    await block({ slot: 0 });
    const [{ id }] = await blocks.find();
    for (const [method, url] of [
      ['POST', '/me/blocks'],
      ['GET', '/me/blocks'],
      ['DELETE', `/me/blocks/${id}`],
    ] as const) {
      const res = await call(method, url, {
        as: 'not-a-session',
        body: { slot: 1 },
      });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
    expect(await pairs()).toEqual([`${me}→${bear}`]);
  });

  it('건물 칸으로 그 칸의 이웃을 차단하고, 다시 보내도 처음 차단한 때 그대로 한 줄이다', async () => {
    await block({ slot: 0 });
    later(5);
    await block({ slot: 0 });
    expect(await blocks.find()).toEqual([
      {
        id: expect.any(Number),
        blockerId: me,
        blockedId: bear,
        createdAt: WED_NOON,
      },
    ]);
  });

  it('본문이 넷 가운데 하나의 모양이 아니면 400 invalid-body이고 남기지 않는다', async () => {
    for (const body of [
      {},
      [],
      { slot: '0' },
      { slot: -1 },
      { slot: 0.5 },
      { slot: 0, cheerId: 1 },
      { roomKey: 'short' },
      { roomKey: 'AAAAAAAAAAAAAAA=' },
      { roomKey: 1 },
      { roomKey: await key(bear), slot: 0 },
      { guestbookEntryId: 0 },
      { cheerId: '1' },
      { userId: bear },
    ]) {
      const res = await call('POST', '/me/blocks', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await blocks.count()).toBe(0);
  });

  it('빈 칸, 없는 열쇠, 내 열쇠, 가리킬 수 없는 글·응원은 404이고 남기지 않는다', async () => {
    const stranger = await member(RABBIT_GIRL, '토끼');
    const mine = await record(dog, me);
    const deleted = await record(me, bear, null);
    // 나를 차단한 토끼의 방에 멍멍이 쓴 글(그 방명록은 볼 수 없다)
    const hidden = await record(stranger, dog);
    await blocks.insert({
      blockerId: stranger,
      blockedId: me,
      createdAt: new Date(),
    });
    // 응원 없는 방문, 남의 방에 남긴 응원
    const plain = await visited(me, bear);
    const others = await visited(dog, bear, true);
    for (const body of [
      { slot: 2 },
      { slot: 255 },
      { roomKey: 'AAAAAAAAAAAAAAAA' },
      { roomKey: await key(me) },
      { guestbookEntryId: mine },
      { guestbookEntryId: deleted },
      { guestbookEntryId: hidden },
      { guestbookEntryId: hidden + 100 },
      { cheerId: plain },
      { cheerId: others },
      { cheerId: others + 100 },
    ]) {
      const res = await call('POST', '/me/blocks', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
    expect(await pairs()).toEqual([`${stranger}→${me}`]);
  });

  it('방 열쇠로 그 방 주인을 차단한다(내 건물에 없어도)', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    await block({ roomKey: await key(rabbit) });
    expect(await pairs()).toEqual([`${me}→${rabbit}`]);
  });

  it('방명록 글로 내 방, 내 건물 이웃 방, 열쇠로 건너간 방에 글을 쓴 회원을 차단한다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    const stranger = await member(CAT_GIRL, '고양이');
    await block({ guestbookEntryId: await record(me, bear) });
    // 멍멍(1번 칸)의 방에 토끼가 쓴 글
    await block({ guestbookEntryId: await record(dog, rabbit) });
    // 내 건물 밖 고양이의 방에 멍멍이 쓴 글
    await block({ guestbookEntryId: await record(stranger, dog) });
    expect(await pairs()).toEqual([
      `${me}→${bear}`,
      `${me}→${rabbit}`,
      `${me}→${dog}`,
    ]);
  });

  it('방 주인은 내 방의 비밀글로 쓴 회원을 차단하고, 다른 방의 비밀글로는 404다', async () => {
    // 멍멍(1번 칸)의 방에 곰돌이가 쓴 비밀글
    const res = await call('POST', '/me/blocks', {
      body: { guestbookEntryId: await record(dog, bear, '비밀', true) },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not-found' });
    await block({ guestbookEntryId: await record(me, bear, '비밀', true) });
    expect(await pairs()).toEqual([`${me}→${bear}`]);
  });

  it('소식의 응원으로 내 방을 응원한 회원을 차단하고, 소식의 응원에는 그 방문 줄 번호와 방 열쇠가 있다', async () => {
    const cheer = await visited(me, bear, true);
    const [day] = (await news()).days;
    expect(day.cheers).toEqual([
      {
        id: cheer,
        avatar: BEAR_BOY,
        nickname: '곰돌이',
        roomKey: await key(bear),
      },
    ]);
    await block({ cheerId: cheer });
    expect(await pairs()).toEqual([`${me}→${bear}`]);
  });

  it('차단하면 어느 쪽이든 서로의 건물에서 빠지고 후보가 되지 않는다', async () => {
    await neighbor(bear, 0, me);
    await neighbor(bear, 1, dog);
    expect(await building(me, token)).toEqual([
      [0, bear],
      [1, dog],
    ]);
    await block({ slot: 0 });
    // 내 건물: 곰돌이 칸을 비우고, 남은 후보(멍멍은 이미 있다)가 없어 빈 방이다
    expect(await building(me, token)).toEqual([[1, dog]]);
    // 곰돌이 건물: 나를 빼고, 새로고침해도 다시 넣지 않는다
    expect(await building(bear, bearToken)).toEqual([[1, dog]]);
    const res = await call('POST', '/me/neighbors/refresh', { as: bearToken });
    expect(res.statusCode).toBe(200);
    expect(
      (await neighbors.findBy({ userId: bear })).map((r) => r.neighborId),
    ).toEqual([dog]);
  });

  it('차단하면 어느 쪽이든 열쇠로 방을 구경·응원하거나 방명록을 보고 쓸 수 없다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    const rabbitToken = await session(rabbit);
    await block({ roomKey: await key(rabbit) });
    for (const [as, owner] of [
      [token, rabbit],
      [rabbitToken, me],
    ] as const) {
      const room = `/rooms/${await key(owner)}`;
      for (const [method, url] of [
        ['POST', `${room}/visits`],
        ['PUT', `${room}/cheer`],
        ['GET', `${room}/guestbook`],
        ['POST', `${room}/guestbook`],
      ] as const) {
        const res = await call(method, url, { as, body: { body: '안녕' } });
        expect(res.statusCode, `${method} ${url}`).toBe(404);
        expect(res.json()).toEqual({ error: 'not-found' });
      }
    }
    expect(await visits.count()).toBe(0);
    expect(await entries.count()).toBe(0);
  });

  it('차단하면 어느 쪽이든 그 칸으로 방을 구경·응원하거나 방명록을 보고 쓸 수 없다(건물을 다시 보기 전에도)', async () => {
    await neighbor(bear, 0, me);
    await block({ slot: 0 });
    for (const as of [token, bearToken]) {
      for (const [method, url] of [
        ['POST', '/me/neighbors/0/visits'],
        ['PUT', '/me/neighbors/0/cheer'],
        ['GET', '/me/neighbors/0/guestbook'],
        ['POST', '/me/neighbors/0/guestbook'],
      ] as const) {
        const res = await call(method, url, { as, body: { body: '안녕' } });
        expect(res.statusCode, `${method} ${url}`).toBe(404);
        expect(res.json()).toEqual({ error: 'not-found' });
      }
    }
    expect(await visits.count()).toBe(0);
    expect(await entries.count()).toBe(0);
  });

  it('방 주인과 어느 쪽이든 차단한 회원의 글은 그 방 목록에서 주인과 손님 모두에게 빠지고, 다른 이웃 방명록의 글은 그대로다', async () => {
    // 멍멍이 손님으로 내 방을 본다
    await neighbor(dog, 0, me);
    await record(me, bear, '곰 글');
    later(1);
    await record(me, dog, '멍 글');
    // 멍멍의 방에 나와 곰돌이가 쓴 글
    await neighbor(bear, 0, dog);
    await record(dog, me, '나비가 멍멍에게');
    later(1);
    await record(dog, bear, '곰이 멍멍에게');
    // 차단은 곰돌이가 나에게 한다(방향은 상관없다)
    await neighbor(bear, 1, me);
    await block({ slot: 1 }, bearToken);
    expect(await guestbook('/me/guestbook')).toEqual(['멍 글']);
    expect(await guestbook('/me/neighbors/0/guestbook', dogToken)).toEqual([
      '멍 글',
    ]);
    for (const [url, as] of [
      ['/me/neighbors/1/guestbook', token],
      ['/me/guestbook', dogToken],
      ['/me/neighbors/0/guestbook', bearToken],
    ] as const) {
      expect(await guestbook(url, as), url).toEqual([
        '곰이 멍멍에게',
        '나비가 멍멍에게',
      ]);
    }
  });

  it('차단한 회원의 글로는 내 방명록 새 글 표시가 켜지지 않고 소식의 글 수에도 세지 않는다', async () => {
    await visited(me, bear);
    await record(me, bear);
    await block({ slot: 0 });
    expect(await dots()).toEqual({ news: false, guestbook: false });
    expect((await news()).days).toEqual([]);
    later(1);
    await visited(me, dog);
    await record(me, dog);
    expect(await dots()).toEqual({ news: true, guestbook: true });
    expect((await news()).days).toEqual([
      { day: TODAY, visitors: 1, guestbook: 1, cheers: [] },
    ]);
  });

  it('방 주인과 어느 쪽이든 차단한 방문자의 방문·응원은 소식(놀러 온 수, 응원, 가장 늦은 소식, 새 소식 표시)에서 빠진다', async () => {
    await visited(me, dog, true);
    later(1);
    await visited(me, bear, true);
    const before = await news();
    expect(before.days[0].visitors).toBe(2);
    // 곰돌이가 나를 차단한다
    await neighbor(bear, 0, me);
    await block({ slot: 0 }, bearToken);
    const after = await news();
    expect(after).toMatchObject({
      days: [
        {
          day: TODAY,
          visitors: 1,
          guestbook: 0,
          cheers: [{ avatar: DOG_BOY, nickname: '멍멍' }],
        },
      ],
      latest: WED_NOON.toISOString(),
    });
    const res = await call('PUT', '/me/news/seen', {
      body: { latest: after.latest },
    });
    expect(res.statusCode).toBe(204);
    expect((await dots()).news).toBe(false);
  });

  it('풀면 건물 후보·방·방명록·소식이 다시 돌아온다', async () => {
    await visited(me, bear, true);
    await record(me, bear, '곰 글');
    await block({ slot: 0 });
    expect(await building(me, token)).toEqual([[1, dog]]);
    const [{ id }] = await list();
    const res = await call('DELETE', `/me/blocks/${id}`);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(await blocks.count()).toBe(0);
    expect(await guestbook('/me/guestbook')).toEqual(['곰 글']);
    expect((await news()).days[0].cheers).toMatchObject([{ avatar: BEAR_BOY }]);
    // 빈 0번 칸을 다시 후보가 된 곰돌이로 채운다
    expect(await building(me, token)).toEqual([
      [0, bear],
      [1, dog],
    ]);
    const visit = await call('POST', '/me/neighbors/0/visits');
    expect(visit.statusCode).toBe(200);
  });

  it('차단 목록은 내가 차단한 회원만 늦게 차단한 순으로 지금 모습·닉네임과 함께 주고, 회원 번호는 주지 않는다', async () => {
    await block({ slot: 0 });
    later(1);
    await block({ slot: 1 });
    // 남의 차단은 보이지 않는다
    await neighbor(bear, 0, dog);
    await block({ slot: 0 }, bearToken);
    await users.update({ id: bear }, { nickname: '큰곰' });
    const res = await call('GET', '/me/blocks');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      blocks: [
        {
          id: expect.any(Number),
          avatar: DOG_BOY,
          nickname: '멍멍',
          blockedAt: new Date(WED_NOON.getTime() + MINUTE_MS).toISOString(),
        },
        {
          id: expect.any(Number),
          avatar: BEAR_BOY,
          nickname: '큰곰',
          blockedAt: WED_NOON.toISOString(),
        },
      ],
    });
    expect(await list(dogToken)).toEqual([]);
  });

  it('내 차단이 아니거나 번호가 아니면 풀기는 404이고 아무것도 지우지 않는다', async () => {
    await neighbor(bear, 0, dog);
    await block({ slot: 0 }, bearToken);
    const [{ id }] = await blocks.find();
    for (const target of [String(id), String(id + 100), '0', 'x', '01']) {
      const res = await call('DELETE', `/me/blocks/${target}`);
      expect(res.statusCode, target).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
    expect(await pairs()).toEqual([`${bear}→${dog}`]);
  });

  it('차단한 회원이나 차단당한 회원이 탈퇴하면 그 차단이 같이 지워진다', async () => {
    await block({ slot: 0 });
    await block({ slot: 1 });
    await users.delete({ id: bear });
    expect(await pairs()).toEqual([`${me}→${dog}`]);
    await users.delete({ id: me });
    expect(await blocks.count()).toBe(0);
  });
});
