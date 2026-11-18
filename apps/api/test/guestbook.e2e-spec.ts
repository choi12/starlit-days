// 실제 MySQL로 이웃 방 방명록을 칸 번호나 방 열쇠로 보고 쓰는지(방 주인의 하루, 이용 규칙 동의, 글 규칙·욕설, 1분 3개·24시간 50개),
// 친구 방에만 비밀글을 쓰고 그 글은 방 주인과 쓴 사람만 보는지, 쓴 사람과 방 주인만 지우는지, 목록을 늦게 쓴 순으로 나눠 주고 30일만 보이는지, 탈퇴하거나 30일이 지나면 글이 지워지는지,
// 본 시각을 남기면 내 방의 새 글 표시가 꺼지고 그 뒤 글에 다시 켜지는지 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import {
  type Avatar,
  BUILDING_NEIGHBORS,
  DEFAULT_AVATARS,
} from '@starlit-days/pixel-art';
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
import { FriendRequest } from '../src/friends/friend-request.entity.js';
import { Friendship } from '../src/friends/friendship.entity.js';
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

// 쓴 사람을 모습으로 구별한다
const CAT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'cat' };
const DOG_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'dog' };
const BEAR_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'bear' };

type MemberOptions = {
  avatar?: Avatar;
  nickname?: string | null;
  timeZone?: string | null;
  dayStartHour?: number | null;
  // 동의한 이용 규칙 판. null이면 동의하지 않은 회원이다
  rules?: string | null;
};

type EntryBody = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  body: string | null;
  secret: boolean;
  createdAt: string;
  mine: boolean;
};

// 이웃 방 방명록에는 나와 방 주인이 친구인지(friend)가 있다
type PageBody = { entries: EntryBody[]; more: boolean; friend?: boolean };

describe('방명록', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let entries: Repository<GuestbookEntry>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 쓰는 회원과 그 세션 토큰. 건물 0번 칸에 방 주인 owner가 산다
  let me = 0;
  let token = '';
  let owner = 0;
  let ownerToken = '';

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
    rules = RULES_VERSION,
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
    if (rules !== null)
      await db
        .getRepository(UserRuleAgreement)
        .insert({ userId: id, version: rules, agreedAt: now });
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

  // owner를 0번 칸 이웃으로 둔 회원과 그 세션 토큰
  async function writer(options?: MemberOptions): Promise<[number, string]> {
    const id = await member(options);
    await neighbor(0, owner, id);
    return [id, await session(id)];
  }

  async function write(
    body: string,
    { as = token, slot = 0, secret = undefined as boolean | undefined } = {},
  ) {
    const res = await call('POST', `/me/neighbors/${slot}/guestbook`, {
      as,
      body: { body, secret },
    });
    expect(res.statusCode, res.body).toBe(201);
    return res.json<EntryBody>();
  }

  // 두 회원을 친구로 둔다(한 쌍에 두 줄)
  async function befriend(a: number, b: number) {
    const createdAt = new Date();
    await db.getRepository(Friendship).insert([
      { userId: a, friendId: b, createdAt, accepted: false },
      { userId: b, friendId: a, createdAt, accepted: true },
    ]);
  }

  const keyOf = async (id: number) =>
    (await users.findOneByOrFail({ id })).roomKey;

  async function page(url: string, as = token): Promise<PageBody> {
    const res = await call('GET', url, { as });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<PageBody>();
  }

  // 날짜를 정해 글을 바로 넣는다
  async function record(
    ownerId: number,
    writerId: number,
    day: string,
    {
      body = '안녕하세요' as string | null,
      createdAt = new Date(`${day}T03:00:00Z`),
    } = {},
  ): Promise<number> {
    const { identifiers } = await entries.insert({
      ownerId,
      writerId,
      day,
      body,
      createdAt,
    });
    return identifiers[0].id as number;
  }

  const later = (minutes: number) =>
    vi.setSystemTime(new Date(Date.now() + minutes * MINUTE_MS));

  const bodies = (rows: { body: string | null }[]) => rows.map((r) => r.body);

  // 내 방명록 첫 쪽에서 가장 늦게 쓴 글의 쓴 시각을 본 시각으로 남긴다
  async function seen(latest: string, as = ownerToken): Promise<void> {
    const res = await call('PUT', '/me/guestbook/seen', {
      as,
      body: { latest },
    });
    expect(res.statusCode, res.body).toBe(204);
    expect(res.body).toBe('');
  }

  // 내 방 응답의 새 글 표시
  async function unseen(as = ownerToken): Promise<boolean> {
    const res = await call('GET', '/me/room', { as });
    expect(res.statusCode).toBe(200);
    return res.json<{ guestbook: boolean }>().guestbook;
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
    entries = db.getRepository(GuestbookEntry);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 모습·세션·이웃 목록·방문 기록·방명록이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    owner = await member({ nickname: '주인' });
    ownerToken = await session(owner);
    me = await member({ avatar: CAT_GIRL, nickname: '나비' });
    token = await session(me);
    await neighbor(0, owner);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 모든 요청이 401이다', async () => {
    const id = await record(owner, me, '2026-11-18');
    const room = `/rooms/${(await users.findOneByOrFail({ id: owner })).roomKey}`;
    for (const [method, url] of [
      ['GET', '/me/neighbors/0/guestbook'],
      ['POST', '/me/neighbors/0/guestbook'],
      ['GET', `${room}/guestbook`],
      ['POST', `${room}/guestbook`],
      ['GET', '/me/guestbook'],
      ['PUT', '/me/guestbook/seen'],
      ['DELETE', `/guestbook-entries/${id}`],
    ] as const) {
      const res = await call(method, url, {
        as: 'not-a-session',
        body: { body: '안녕' },
      });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
    expect(bodies(await entries.find())).toEqual(['안녕하세요']);
  });

  it('빈 칸, 칸 수를 넘는 칸, 칸 번호가 아닌 것은 404이고 아무것도 남기지 않는다', async () => {
    for (const slot of ['1', String(BUILDING_NEIGHBORS), '01', '-1', 'x']) {
      for (const method of ['GET', 'POST'] as const) {
        const res = await call(method, `/me/neighbors/${slot}/guestbook`, {
          body: { body: '안녕' },
        });
        expect(res.statusCode, `${method} ${slot}`).toBe(404);
        expect(res.json()).toEqual({ error: 'not-found' });
      }
    }
    expect(await entries.count()).toBe(0);
    expect(await db.getRepository(RoomVisit).count()).toBe(0);
  });

  it('글을 남기면 201로 한 줄로 맞춘 글을 돌려주고, 방 주인의 하루로 글과 방문 줄을 남기며, 쓴 사람의 회원 번호 대신 방 열쇠를 준다', async () => {
    // 로스앤젤레스 주인의 오늘은 2026-11-17이다
    const far = await member({ timeZone: 'America/Los_Angeles' });
    await neighbor(1, far);
    const res = await call('POST', '/me/neighbors/1/guestbook', {
      body: { body: '  오늘도\n\n 힘내요 :)  ' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    const entry = res.json<EntryBody>();
    expect(entry).toEqual({
      id: expect.any(Number),
      avatar: CAT_GIRL,
      nickname: '나비',
      roomKey: (await users.findOneByOrFail({ id: me })).roomKey,
      body: '오늘도 힘내요 :)',
      secret: false,
      createdAt: WED_NOON.toISOString(),
      mine: true,
    });
    expect(await entries.find()).toEqual([
      {
        id: entry.id,
        ownerId: far,
        writerId: me,
        day: '2026-11-17',
        body: '오늘도 힘내요 :)',
        secret: false,
        createdAt: WED_NOON,
      },
    ]);
    const visits = await db.getRepository(RoomVisit).find();
    expect(
      visits.map(({ ownerId, day, visitorId }) => [ownerId, day, visitorId]),
    ).toEqual([[far, '2026-11-17', me]]);
  });

  it('방 주인이 하루 시각을 고르지 않았으면 쓴 사람의 하루로 남긴다', async () => {
    const unset = await member({ timeZone: null, dayStartHour: null });
    // 쓴 사람은 서울 아침 6시에 하루가 바뀌어서 서울 새벽 5시는 아직 전날이다
    const early = await member({ dayStartHour: 6 });
    await neighbor(0, unset, early);
    vi.setSystemTime(new Date('2026-11-17T20:00:00Z'));
    await write('안녕', { as: await session(early) });
    expect((await entries.findOneByOrFail({ ownerId: unset })).day).toBe(
      '2026-11-17',
    );
  });

  it('지금 판의 이용 규칙에 동의하지 않았으면 409이고 아무것도 남기지 않는다', async () => {
    for (const rules of [null, '2026-01-01']) {
      const [, as] = await writer({ rules });
      const res = await call('POST', '/me/neighbors/0/guestbook', {
        as,
        body: { body: '안녕' },
      });
      expect(res.statusCode, String(rules)).toBe(409);
      expect(res.json()).toEqual({ error: 'rules-required' });
    }
    expect(await entries.count()).toBe(0);
    expect(await db.getRepository(RoomVisit).count()).toBe(0);
  });

  it('글 규칙에 맞지 않으면 400 invalid-body이고 남기지 않는다', async () => {
    for (const body of [
      {},
      { body: null },
      { body: 3 },
      { body: '' },
      { body: ' \n ' },
      { body: '가'.repeat(51) },
      { body: '안녕\u0000' },
      { body: '별\ud83c' },
    ]) {
      const res = await call('POST', '/me/neighbors/0/guestbook', { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await entries.count()).toBe(0);
  });

  it('50자는 이모지까지 그대로 남는다', async () => {
    // 이모지는 한 글자(🌟, ✨)이거나 두 글자(👍🏻, 엄지와 피부색)다
    const fifty = '가'.repeat(46) + '🌟✨👍🏻';
    await write(fifty);
    expect(bodies(await entries.find())).toEqual([fifty]);
    expect(bodies((await page('/me/neighbors/0/guestbook')).entries)).toEqual([
      fifty,
    ]);
  });

  it('욕설이 있으면 400 banned-word이고, 띄어 쓴 보통 문장과 사칭어가 든 글은 남긴다', async () => {
    for (const body of ['진짜 씨발 짜증나', '미친']) {
      const res = await call('POST', '/me/neighbors/0/guestbook', {
        body: { body },
      });
      expect(res.statusCode, body).toBe(400);
      expect(res.json()).toEqual({ error: 'banned-word' });
    }
    await write('유리병 신기해요');
    await write('운영자님 고마워요');
    await write('Starlit Days 최고!');
    expect(await entries.count()).toBe(3);
  });

  it('한 회원은 모든 방을 합쳐 1분에 3개까지 쓰고, 1분이 지나면 다시 쓴다', async () => {
    await neighbor(1, await member());
    await write('하나');
    await write('둘');
    await write('셋', { slot: 1 });
    const res = await call('POST', '/me/neighbors/1/guestbook', {
      body: { body: '넷' },
    });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'too-fast' });
    // 다른 회원은 막히지 않는다
    const [, other] = await writer();
    await write('다른 회원', { as: other });

    later(1);
    await write('넷', { slot: 1 });
    expect(await entries.count()).toBe(5);
  });

  it('동시에 보내도 1분에 3개만 남는다', async () => {
    const results = await Promise.all(
      ['1', '2', '3', '4', '5'].map((body) =>
        call('POST', '/me/neighbors/0/guestbook', { body: { body } }),
      ),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([
      201, 201, 201, 429, 429,
    ]);
    expect(await entries.count()).toBe(3);
  });

  it('지운 글도 세어 24시간에 50개까지 쓰고, 넘으면 1분 한도보다 하루 한도를 먼저 알린다', async () => {
    // 23시간 59분 전에 쓴 47개, 그 가운데 10개는 지웠다
    const dayAgo = new Date(WED_NOON.getTime() - (24 * 60 - 1) * MINUTE_MS);
    for (let i = 0; i < 47; i++)
      await record(owner, me, '2026-11-17', {
        body: i < 10 ? null : '안녕',
        createdAt: dayAgo,
      });
    await write('48');
    await write('49');
    await write('50');
    const res = await call('POST', '/me/neighbors/0/guestbook', {
      body: { body: '51' },
    });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'daily-limit' });

    // 24시간이 지난 글은 세지 않는다
    later(1);
    await write('51');
    expect(await entries.count()).toBe(51);
  });

  it('열쇠로는 내 건물에 없는 방의 방명록도 칸 방과 같이 보고 쓰고, 방 주인의 하루로 글과 방문 줄을 남긴다', async () => {
    // 로스앤젤레스 주인의 오늘은 2026-11-17이다. 내 건물에는 없다
    const far = await member({ timeZone: 'America/Los_Angeles' });
    const room = `/rooms/${(await users.findOneByOrFail({ id: far })).roomKey}`;
    const res = await call('POST', `${room}/guestbook`, {
      body: { body: ' 놀러 왔어요 ' },
    });
    expect(res.statusCode, res.body).toBe(201);
    const entry = res.json<EntryBody>();
    expect(entry).toMatchObject({ body: '놀러 왔어요', mine: true });
    expect(await page(`${room}/guestbook`)).toEqual({
      entries: [entry],
      more: false,
      friend: false,
    });
    expect(await entries.find()).toMatchObject([
      { ownerId: far, writerId: me, day: '2026-11-17' },
    ]);
    expect(await db.getRepository(RoomVisit).find()).toMatchObject([
      { ownerId: far, day: '2026-11-17', visitorId: me },
    ]);
  });

  it('열쇠로 쓰는 글도 글 규칙·욕설·이용 규칙 동의를 칸 방과 같이 검사한다', async () => {
    const room = `/rooms/${(await users.findOneByOrFail({ id: owner })).roomKey}`;
    for (const [body, as, status, error] of [
      ['', token, 400, 'invalid-body'],
      ['씨발', token, 400, 'banned-word'],
      [
        '안녕',
        await session(await member({ rules: null })),
        409,
        'rules-required',
      ],
    ] as const) {
      const res = await call('POST', `${room}/guestbook`, {
        as,
        body: { body },
      });
      expect(res.statusCode, body).toBe(status);
      expect(res.json()).toEqual({ error });
    }
    expect(await entries.count()).toBe(0);
  });

  it('친구 방에 남긴 비밀글은 방 주인과 쓴 사람에게 글로, 다른 손님에게는 글 없이 쓴 사람과 자리만 칸·열쇠 모두 보인다', async () => {
    await befriend(me, owner);
    const [, dogBoy] = await writer({ avatar: DOG_BOY, nickname: '멍멍' });
    const room = `/rooms/${await keyOf(owner)}`;
    const secret = await write(' 우리끼리\n 비밀 ', { secret: true });
    expect(secret).toMatchObject({
      body: '우리끼리 비밀',
      secret: true,
      mine: true,
    });
    later(1);
    const keyed = await call('POST', `${room}/guestbook`, {
      body: { body: '열쇠로 쓴 비밀', secret: true },
    });
    expect(keyed.statusCode, keyed.body).toBe(201);
    later(1);
    const open = await write('멍멍 글', { as: dogBoy });
    expect(await entries.find({ order: { id: 'ASC' } })).toMatchObject([
      { writerId: me, body: '우리끼리 비밀', secret: true },
      { writerId: me, body: '열쇠로 쓴 비밀', secret: true },
      { secret: false },
    ]);

    // 다른 손님은 비밀글의 쓴 사람(모습·닉네임·방 열쇠)과 쓴 때만 받는다
    const hidden = {
      avatar: CAT_GIRL,
      nickname: '나비',
      roomKey: await keyOf(me),
      body: null,
      secret: true,
      mine: false,
    };
    const shown = { ...open, mine: false };
    for (const url of ['/me/neighbors/0/guestbook', `${room}/guestbook`]) {
      const { entries: rows } = await page(url, dogBoy);
      expect(rows, url).toEqual([
        { ...open },
        {
          ...hidden,
          id: keyed.json<EntryBody>().id,
          createdAt: expect.any(String),
        },
        { ...hidden, id: secret.id, createdAt: secret.createdAt },
      ]);
    }
    // 쓴 사람과 방 주인은 글을 본다
    expect(bodies((await page('/me/neighbors/0/guestbook')).entries)).toEqual([
      '멍멍 글',
      '열쇠로 쓴 비밀',
      '우리끼리 비밀',
    ]);
    const mine = await page('/me/guestbook', ownerToken);
    expect(mine.entries).toEqual([
      shown,
      { ...keyed.json<EntryBody>(), mine: false },
      { ...secret, mine: false },
    ]);
  });

  it('친구가 아닌 방에 비밀글을 쓰면(신청만 했어도) 409 not-friends이고 글도 방문도 남기지 않으며, secret이 false면 보통 글이다', async () => {
    await db.getRepository(FriendRequest).insert({
      requesterId: me,
      recipientId: owner,
      requestedAt: new Date(),
    });
    const room = `/rooms/${await keyOf(owner)}`;
    for (const url of ['/me/neighbors/0/guestbook', `${room}/guestbook`]) {
      const res = await call('POST', url, {
        body: { body: '비밀', secret: true },
      });
      expect(res.statusCode, url).toBe(409);
      expect(res.json()).toEqual({ error: 'not-friends' });
    }
    expect(await entries.count()).toBe(0);
    expect(await db.getRepository(RoomVisit).count()).toBe(0);

    expect(await write('보통 글', { secret: false })).toMatchObject({
      body: '보통 글',
      secret: false,
    });
  });

  it('secret이 boolean이 아니면 400 invalid-body이고 남기지 않는다', async () => {
    await befriend(me, owner);
    for (const secret of ['true', 1, null, {}]) {
      const res = await call('POST', '/me/neighbors/0/guestbook', {
        body: { body: '비밀', secret },
      });
      expect(res.statusCode, JSON.stringify(secret)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await entries.count()).toBe(0);
  });

  it('이웃 방 방명록의 friend는 나와 방 주인이 친구인지다(칸·열쇠)', async () => {
    const room = `/rooms/${await keyOf(owner)}`;
    const friend = async () =>
      Promise.all(
        ['/me/neighbors/0/guestbook', `${room}/guestbook`].map(
          async (url) => (await page(url)).friend,
        ),
      );
    // 받은 신청만으로는 친구가 아니다
    await db.getRepository(FriendRequest).insert({
      requesterId: owner,
      recipientId: me,
      requestedAt: new Date(),
    });
    expect(await friend()).toEqual([false, false]);
    await befriend(me, owner);
    expect(await friend()).toEqual([true, true]);
  });

  it('친구를 끊어도 비밀글은 방 주인과 쓴 사람만 보고, 새 비밀글은 쓸 수 없다', async () => {
    await befriend(me, owner);
    const [, dogBoy] = await writer({ avatar: DOG_BOY });
    await write('끊기 전 비밀', { secret: true });
    const res = await call('DELETE', `/me/friends/${await keyOf(owner)}`);
    expect(res.statusCode, res.body).toBe(204);

    expect(await page('/me/neighbors/0/guestbook')).toMatchObject({
      entries: [{ body: '끊기 전 비밀', secret: true }],
      friend: false,
    });
    expect((await page('/me/guestbook', ownerToken)).entries).toMatchObject([
      { body: '끊기 전 비밀', secret: true },
    ]);
    expect(
      (await page('/me/neighbors/0/guestbook', dogBoy)).entries,
    ).toMatchObject([{ body: null, secret: true }]);
    const again = await call('POST', '/me/neighbors/0/guestbook', {
      body: { body: '비밀', secret: true },
    });
    expect(again.statusCode).toBe(409);
  });

  it('목록은 방 주인의 오늘부터 30일 동안 받은 글을 늦게 쓴 순으로 주고, 지운 글은 빼며, 닉네임은 읽는 때의 것이고, 쓴 사람의 방 열쇠가 있다', async () => {
    const [dogId, dogBoy] = await writer({ avatar: DOG_BOY, nickname: '멍멍' });
    const old = await member();
    // 서울 주인의 오늘은 2026-11-18이라 2026-10-20까지 보인다
    await record(owner, old, '2026-10-19', { body: '30일 전' });
    await record(owner, old, '2026-10-20', { body: '29일 전' });
    await record(owner, old, '2026-11-17', { body: null });
    await write('나비 글');
    later(1);
    await write('멍멍 글', { as: dogBoy });
    await users.update({ id: dogId }, { nickname: '바둑이' });

    const guest = await page('/me/neighbors/0/guestbook');
    expect(guest.more).toBe(false);
    const keys = new Map(
      (await users.find()).map((user) => [user.roomKey, user.id]),
    );
    expect(
      guest.entries.map(({ avatar, nickname, roomKey, body, mine }) => ({
        avatar,
        nickname,
        writer: keys.get(roomKey),
        body,
        mine,
      })),
    ).toEqual([
      {
        avatar: DOG_BOY,
        nickname: '바둑이',
        writer: dogId,
        body: '멍멍 글',
        mine: false,
      },
      {
        avatar: CAT_GIRL,
        nickname: '나비',
        writer: me,
        body: '나비 글',
        mine: true,
      },
      {
        avatar: BEAR_BOY,
        nickname: '이웃',
        writer: old,
        body: '29일 전',
        mine: false,
      },
    ]);
    expect(guest.entries[2].createdAt).toBe('2026-10-20T03:00:00.000Z');

    // 방 주인은 내 방명록으로 같은 글을 본다
    const mine = await page('/me/guestbook', ownerToken);
    expect(mine).toEqual({
      entries: guest.entries.map((entry) => ({ ...entry, mine: false })),
      more: false,
    });
  });

  it('지운 글을 빼고 50개씩 나눠 주고, 마지막 글 번호를 before로 넘기면 그 앞의 글을 준다', async () => {
    const other = await member();
    const ids: number[] = [];
    for (let i = 0; i < 52; i++)
      ids.push(await record(owner, other, '2026-11-18', { body: `${i}` }));
    // 가장 늦게 쓴 글 셋은 지웠다
    for (let i = 0; i < 3; i++)
      await record(owner, other, '2026-11-18', { body: null });

    const first = await page('/me/guestbook', ownerToken);
    expect(first.more).toBe(true);
    expect(first.entries.map((e) => e.id)).toEqual(ids.slice(2).reverse());
    const next = await page(
      `/me/guestbook?before=${first.entries.at(-1)!.id}`,
      ownerToken,
    );
    expect(next).toEqual({
      entries: [
        expect.objectContaining({ id: ids[1], body: '1' }),
        expect.objectContaining({ id: ids[0], body: '0' }),
      ],
      more: false,
    });
    expect(
      (await page(`/me/neighbors/0/guestbook?before=${ids[2]}`)).entries.map(
        (e) => e.id,
      ),
    ).toEqual([ids[1], ids[0]]);
  });

  it('before가 글 번호가 아니면 400이다', async () => {
    for (const query of ['0', 'x', '-1', '1.5', '', '1&before=2']) {
      for (const [url, as] of [
        ['/me/guestbook', ownerToken],
        ['/me/neighbors/0/guestbook', token],
      ]) {
        const res = await call('GET', `${url}?before=${query}`, { as });
        expect(res.statusCode, `${url} ${query}`).toBe(400);
        expect(res.json()).toEqual({ error: 'invalid-before' });
      }
    }
  });

  it('하루 시각을 고르지 않은 회원의 내 방명록은 409다', async () => {
    const unset = await member({ timeZone: null, dayStartHour: null });
    const res = await call('GET', '/me/guestbook', {
      as: await session(unset),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'day-settings-required' });
  });

  it('목록을 보기만 해서는 방문을 남기지 않는다', async () => {
    await page('/me/neighbors/0/guestbook');
    expect(await db.getRepository(RoomVisit).count()).toBe(0);
  });

  it('쓴 사람은 자기 글을, 방 주인은 자기 방의 모든 글을 지우고, 그 밖에는 404다', async () => {
    const [, dogBoy] = await writer({ avatar: DOG_BOY });
    const stranger = await session(await member());
    const mine = await write('내 글');
    const dogs = await write('멍멍 글', { as: dogBoy });
    const remove = (id: number | string, as = token) =>
      call('DELETE', `/guestbook-entries/${id}`, { as });

    for (const [id, as] of [
      [dogs.id, token],
      [mine.id, stranger],
      [dogs.id, stranger],
      ['0', token],
      ['x', token],
      ['99999999999', token],
    ] as const) {
      const res = await remove(id, as);
      expect(res.statusCode, `${id}`).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }

    const res = await remove(mine.id);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect((await remove(dogs.id, ownerToken)).statusCode).toBe(204);
    // 이미 지운 글
    expect((await remove(mine.id)).statusCode).toBe(404);
    expect((await remove(dogs.id, ownerToken)).statusCode).toBe(404);

    // 줄은 글 없이 남고 목록에서는 빠진다
    expect(bodies(await entries.find())).toEqual([null, null]);
    expect(await page('/me/guestbook', ownerToken)).toEqual({
      entries: [],
      more: false,
    });
  });

  it('쓴 사람이나 방 주인이 탈퇴하면 그 글이 지워진다', async () => {
    const [dogId, dogBoy] = await writer({ avatar: DOG_BOY });
    const other = await member();
    await neighbor(1, other);
    await write('주인 방에 쓴 글');
    await write('멍멍 글', { as: dogBoy });
    await write('다른 방에 쓴 글', { slot: 1 });

    await users.delete({ id: dogId });
    expect(bodies(await entries.find({ order: { id: 'ASC' } }))).toEqual([
      '주인 방에 쓴 글',
      '다른 방에 쓴 글',
    ]);
    await users.delete({ id: owner });
    expect(bodies(await entries.find())).toEqual(['다른 방에 쓴 글']);
  });

  it('글을 남기면 누구의 목록에도 보이지 않는 UTC 날짜 − 30일보다 앞선 지난 글을 지운다', async () => {
    const other = await member();
    await record(other, me, '2026-10-18', { body: '지울 글' });
    await record(other, me, '2026-10-19', { body: '남길 글' });
    await write('새 글');
    expect(bodies(await entries.find({ order: { id: 'ASC' } }))).toEqual([
      '남길 글',
      '새 글',
    ]);
  });

  it('본 적 없는 글이 있으면 방 주인의 내 방에만 새 글 표시가 켜지고, 본 시각을 남기면 꺼지며, 지운 글로는 켜지지 않는다', async () => {
    expect(await unseen()).toBe(false);
    await write('안녕');
    expect(await unseen()).toBe(true);
    // 쓴 사람의 내 방에는 켜지지 않는다
    expect(await unseen(token)).toBe(false);

    await seen((await page('/me/guestbook', ownerToken)).entries[0].createdAt);
    expect(await unseen()).toBe(false);

    later(1);
    const next = await write('또 왔어요');
    expect(await unseen()).toBe(true);
    const res = await call('DELETE', `/guestbook-entries/${next.id}`, {
      as: ownerToken,
    });
    expect(res.statusCode).toBe(204);
    expect(await unseen()).toBe(false);
  });

  it('목록을 받은 뒤 들어온 글은 그 목록으로 본 시각을 남겨도 새 글로 남는다', async () => {
    const [, dogBoy] = await writer({ avatar: DOG_BOY });
    await write('먼저 쓴 글');
    const { entries: shown } = await page('/me/guestbook', ownerToken);

    later(1);
    await write('늦게 쓴 글', { as: dogBoy });
    await seen(shown[0].createdAt);
    expect(await unseen()).toBe(true);
  });

  it('본 시각은 앞으로 돌아가지 않고, 지금보다 늦은 값은 지금으로 남는다', async () => {
    await write('안녕');
    await seen((await page('/me/guestbook', ownerToken)).entries[0].createdAt);

    await seen('2026-11-01T00:00:00Z');
    expect(await unseen()).toBe(false);
    const seenAt = async () =>
      (await users.findOneByOrFail({ id: owner })).guestbookSeenAt;
    expect(await seenAt()).toEqual(WED_NOON);

    later(1);
    const now = new Date();
    await seen('2027-01-01T00:00:00.000Z');
    expect(await seenAt()).toEqual(now);
    // 지금 뒤에 쓴 글은 새 글이다
    later(1);
    await write('또 왔어요');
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
      const res = await call('PUT', '/me/guestbook/seen', {
        as: ownerToken,
        body,
      });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(
      (await users.findOneByOrFail({ id: owner })).guestbookSeenAt,
    ).toBeNull();
  });

  it('30일보다 지난 글만으로는 새 글 표시가 켜지지 않고, 하루 시각을 고르지 않은 회원은 켜지지 않는다', async () => {
    await record(owner, me, '2026-10-19');
    expect(await unseen()).toBe(false);
    await record(owner, me, '2026-10-20');
    expect(await unseen()).toBe(true);

    const unset = await member({ timeZone: null, dayStartHour: null });
    await record(unset, me, '2026-11-18');
    expect(await unseen(await session(unset))).toBe(false);
  });
});
