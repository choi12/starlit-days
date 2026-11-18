// 실제 MySQL로 앱이 보여 준 자리(이웃 방 주인, 방 열쇠로 연 방 주인, 방명록 글, 소식의 응원)로만 신고를 받는지, 신고할 때의 닉네임·글 사본을 남기는지,
// 처리 전인 같은 대상을 합치고 24시간 20건을 넘으면 막는지, 어느 쪽이 탈퇴하거나 글이 사라져도 신고와 사본이 남는지 확인한다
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
import { Report } from '../src/reports/report.entity.js';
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

describe('신고', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let reports: Repository<Report>;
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

  function report(body: unknown, as = token) {
    return app.inject({
      method: 'POST',
      url: '/me/reports',
      headers: {
        authorization: `Bearer ${as}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      payload: body === undefined ? undefined : JSON.stringify(body),
      remoteAddress: client,
    });
  }

  async function reported(body: unknown, as = token): Promise<void> {
    const res = await report(body, as);
    expect(res.statusCode, res.body).toBe(204);
    expect(res.body).toBe('');
  }

  // 모습·닉네임이 있고 지금 가입했으며 서울 자정에 하루가 바뀌는 회원(이웃 후보)
  async function member(
    avatar: Avatar,
    nickname: string | null,
  ): Promise<number> {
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

  // 그 회원의 방 열쇠
  async function key(userId: number): Promise<string> {
    return (await users.findOneByOrFail({ id: userId })).roomKey;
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

  const rows = () => reports.find({ order: { id: 'ASC' } });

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
    reports = db.getRepository(Report);
    entries = db.getRepository(GuestbookEntry);
    visits = db.getRepository(RoomVisit);
    neighbors = db.getRepository(UserNeighbor);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = `203.0.113.${nextClient++}`;
    // 신고는 회원이 지워져도 남으므로 따로 비운다. 회원을 지우면 모습·세션·이웃 목록·방문 기록·방명록이 같이 지워진다
    await reports.clear();
    await db.createQueryBuilder().delete().from(User).execute();
    me = await member(CAT_GIRL, '나비');
    token = await session(me);
    bear = await member(BEAR_BOY, '곰돌이');
    bearToken = await session(bear);
    dog = await member(DOG_BOY, '멍멍');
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

  it('로그인하지 않으면 401이고 남기지 않는다', async () => {
    const res = await report({ slot: 0, reason: 'abuse' }, 'unknown');
    expect(res.statusCode).toBe(401);
    expect(await reports.count()).toBe(0);
  });

  it('이웃 방 주인을 신고하면 그때의 닉네임을 남기고, 닉네임을 바꿔도 사본은 그대로다', async () => {
    await reported({ slot: 0, reason: 'impersonation' });
    await users.update({ id: bear }, { nickname: '바꾼이름' });

    expect(await rows()).toEqual([
      expect.objectContaining({
        reporterId: me,
        reportedId: bear,
        source: 'room',
        reason: 'impersonation',
        nickname: '곰돌이',
        body: null,
        guestbookEntryId: null,
        createdAt: WED_NOON,
        closedAt: null,
        closedBy: null,
        removedBody: false,
        removedNickname: false,
      }),
    ]);
  });

  it('열쇠로 연 방의 주인을 신고하면 이웃 방 주인처럼 닉네임 신고다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    await reported({ roomKey: await key(rabbit), reason: 'impersonation' });

    expect(await rows()).toEqual([
      expect.objectContaining({
        reporterId: me,
        reportedId: rabbit,
        source: 'room',
        reason: 'impersonation',
        nickname: '토끼',
        body: null,
        guestbookEntryId: null,
      }),
    ]);
  });

  it('방명록 글은 어느 방이든 남의 글을 글·닉네임 사본과 함께 신고한다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    const inMyRoom = await record(me, bear, '내 방에 쓴 글');
    const inBearRoom = await record(bear, dog, '곰돌이 방에 쓴 글');
    // 토끼는 내 건물에 없다(열쇠로 건너간 방)
    const inRabbitRoom = await record(rabbit, bear, '토끼 방에 쓴 글');

    await reported({ guestbookEntryId: inMyRoom, reason: 'abuse' });
    await reported({ guestbookEntryId: inBearRoom, reason: 'spam' });
    await reported({ guestbookEntryId: inRabbitRoom, reason: 'abuse' });

    expect(await rows()).toEqual([
      expect.objectContaining({
        reporterId: me,
        reportedId: bear,
        source: 'guestbook',
        reason: 'abuse',
        nickname: '곰돌이',
        body: '내 방에 쓴 글',
        guestbookEntryId: inMyRoom,
      }),
      expect.objectContaining({
        reporterId: me,
        reportedId: dog,
        source: 'guestbook',
        reason: 'spam',
        nickname: '멍멍',
        body: '곰돌이 방에 쓴 글',
        guestbookEntryId: inBearRoom,
      }),
      expect.objectContaining({
        reporterId: me,
        reportedId: bear,
        source: 'guestbook',
        reason: 'abuse',
        nickname: '곰돌이',
        body: '토끼 방에 쓴 글',
        guestbookEntryId: inRabbitRoom,
      }),
    ]);
  });

  it('방 주인은 내 방의 비밀글을 글 사본과 함께 신고하고, 다른 방의 비밀글은 글을 볼 수 없어 404다', async () => {
    const inMyRoom = await record(me, bear, '내 방 비밀글', true);
    // 멍멍(1번 칸)의 방에 곰돌이가 쓴 비밀글
    const inDogRoom = await record(dog, bear, '멍멍 방 비밀글', true);

    const res = await report({ guestbookEntryId: inDogRoom, reason: 'abuse' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not-found' });
    await reported({ guestbookEntryId: inMyRoom, reason: 'abuse' });

    expect(await rows()).toEqual([
      expect.objectContaining({
        reportedId: bear,
        source: 'guestbook',
        body: '내 방 비밀글',
        guestbookEntryId: inMyRoom,
      }),
    ]);
  });

  it('소식의 응원한 이웃은 내 방 방문 줄 가운데 응원한 줄로 신고한다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    const cheer = await visited(me, rabbit, true);

    await reported({ cheerId: cheer, reason: 'harassment' });

    expect(await rows()).toEqual([
      expect.objectContaining({
        reporterId: me,
        reportedId: rabbit,
        source: 'cheer',
        reason: 'harassment',
        nickname: '토끼',
        body: null,
        guestbookEntryId: null,
      }),
    ]);
  });

  it('앱이 보여 줄 수 없는 자리는 404이고 남기지 않는다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    const mine = await record(bear, me, '내가 쓴 글');
    const removed = await record(me, bear, null);
    // 나를 차단한 토끼의 방에 멍멍이 쓴 글(그 방명록은 볼 수 없다)
    const hidden = await record(rabbit, dog, '볼 수 없는 방의 글');
    await db.getRepository(UserBlock).insert({
      blockerId: rabbit,
      blockedId: me,
      createdAt: new Date(),
    });
    const quiet = await visited(me, rabbit);
    const others = await visited(bear, rabbit, true);

    for (const target of [
      { slot: 2 },
      { roomKey: 'AAAAAAAAAAAAAAAA' },
      { roomKey: await key(me) },
      { guestbookEntryId: mine },
      { guestbookEntryId: removed },
      { guestbookEntryId: hidden },
      { guestbookEntryId: 999_999 },
      { cheerId: quiet },
      { cheerId: others },
    ]) {
      const res = await report({ ...target, reason: 'abuse' });
      expect(res.statusCode, JSON.stringify(target)).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
    expect(await reports.count()).toBe(0);
  });

  it('사유가 없거나 목록에 없거나, 자리가 둘이거나 모양이 틀리면 400이다', async () => {
    for (const body of [
      undefined,
      {},
      { slot: 0 },
      { slot: 0, reason: 'other' },
      { slot: 0, reason: '' },
      { slot: 0, guestbookEntryId: 1, reason: 'abuse' },
      { roomKey: 'short', reason: 'abuse' },
      { slot: -1, reason: 'abuse' },
      { slot: 0, reason: 'abuse', note: '설명' },
      { cheerId: 0, reason: 'abuse' },
    ]) {
      const res = await report(body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await reports.count()).toBe(0);
  });

  it('처리 전인 같은 대상을 다시 신고하면 합치고, 처리했거나 닉네임이 바뀌었으면 새로 남긴다', async () => {
    const rabbit = await member(RABBIT_GIRL, '토끼');
    await neighbor(me, 2, rabbit);
    const cheer = await visited(me, rabbit, true);
    const entry = await record(me, bear, '같은 글');

    // 이웃 방과 소식 응원은 같은 회원의 같은 닉네임이면 같은 대상이다. 사유가 달라도 처음 신고 그대로다
    await reported({ slot: 2, reason: 'abuse' });
    await reported({ cheerId: cheer, reason: 'sexual' });
    await reported({ guestbookEntryId: entry, reason: 'abuse' });
    await reported({ guestbookEntryId: entry, reason: 'spam' });
    // 같은 회원의 같은 닉네임이어도 글 신고와 닉네임 신고는 다른 대상이다
    await reported({ slot: 0, reason: 'abuse' });
    expect(
      (await rows()).map((r) => [r.source, r.reportedId, r.reason]),
    ).toEqual([
      ['room', rabbit, 'abuse'],
      ['guestbook', bear, 'abuse'],
      ['room', bear, 'abuse'],
    ]);

    // 다른 사람이 신고하면 따로 남는다
    await neighbor(bear, 0, rabbit);
    await reported({ slot: 0, reason: 'abuse' }, bearToken);
    // 닉네임이 바뀌면 다른 대상이다
    await users.update({ id: rabbit }, { nickname: '깡총' });
    await reported({ slot: 2, reason: 'abuse' });
    // 관리자가 처리한 뒤에는 새로 남긴다
    await reports.update(
      { guestbookEntryId: entry },
      { closedAt: new Date(), closedBy: '운영자' },
    );
    await reported({ guestbookEntryId: entry, reason: 'abuse' });

    expect(
      (await rows()).map((r) => [r.reporterId, r.source, r.nickname]),
    ).toEqual([
      [me, 'room', '토끼'],
      [me, 'guestbook', '곰돌이'],
      [me, 'room', '곰돌이'],
      [bear, 'room', '토끼'],
      [me, 'room', '깡총'],
      [me, 'guestbook', '곰돌이'],
    ]);
  });

  it('24시간에 20건을 넘으면 429 daily-limit이고, 처리 전인 같은 대상은 그대로 합치며, 24시간이 지난 신고는 세지 않는다', async () => {
    const entry = await record(me, bear, '스무 번째 뒤의 글');
    const sent = (hoursAgo: number, i: number) => ({
      reporterId: me,
      reportedId: dog,
      source: 'room' as const,
      reason: 'spam' as const,
      nickname: `멍${i}`,
      createdAt: new Date(WED_NOON.getTime() - hoursAgo * 60 * MINUTE_MS),
      // 처리한 신고도 센다
      closedAt: new Date(),
      closedBy: '운영자',
    });
    // 23시간 전에 19건, 25시간 전에 1건(세지 않는다)을 보냈다
    await reports.insert([
      ...Array.from({ length: 19 }, (_, i) => sent(23, i)),
      sent(25, 19),
    ]);

    await reported({ slot: 0, reason: 'abuse' });
    const blocked = await report({ guestbookEntryId: entry, reason: 'abuse' });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual({ error: 'daily-limit' });
    await reported({ slot: 0, reason: 'sexual' });
    expect(await reports.count()).toBe(21);

    // 23시간 전의 19건이 24시간을 넘긴다
    later(61);
    await reported({ guestbookEntryId: entry, reason: 'abuse' });
    expect(await reports.count()).toBe(22);

    // 다른 회원은 따로 센다
    await neighbor(bear, 0, dog);
    await reported({ slot: 0, reason: 'abuse' }, bearToken);
  });

  it('신고한 사람·신고당한 사람이 탈퇴하거나 글이 사라져도 신고와 사본이 남는다', async () => {
    const entry = await record(me, bear, '사라질 글');
    await reported({ guestbookEntryId: entry, reason: 'abuse' });
    await reported({ slot: 1, reason: 'abuse' });
    // 방명록 글이 사라지면 글 번호만 빈다
    await entries.delete({ id: entry });
    expect((await rows())[0]).toMatchObject({
      guestbookEntryId: null,
      body: '사라질 글',
      nickname: '곰돌이',
    });

    await users.delete({ id: dog });
    await users.delete({ id: me });
    expect(
      (await rows()).map((r) => [r.reporterId, r.reportedId, r.nickname]),
    ).toEqual([
      [null, bear, '곰돌이'],
      [null, null, '멍멍'],
    ]);
  });
});
