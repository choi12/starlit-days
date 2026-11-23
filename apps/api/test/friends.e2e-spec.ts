// 실제 MySQL로 방 화면 자리(건물 칸, 방 열쇠)로 친구 신청을 보내고, 받아 주기·거절·취소·끊기, 서로 신청하면 바로 친구,
// 거절한 신청이 신청한 사람에게만 남는 것, 친구 수·24시간 신청 수 한도, 차단·탈퇴와 건물, 새 친구 소식과 친구 목록,
// 한 시간마다 지난 취소한 신청을 지우는 것을 확인한다
import type { NestNodeApplication } from '@nestjs/platform-node';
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
import { CleanupService } from '../src/cleanup/cleanup.service.js';
import { FriendRequest } from '../src/friends/friend-request.entity.js';
import {
  FRIEND_LIMIT,
  FRIEND_REQUEST_DAILY_LIMIT,
} from '../src/friends/friends.service.js';
import { Friendship } from '../src/friends/friendship.entity.js';
import { UserNeighbor } from '../src/neighbors/user-neighbor.entity.js';
import { TodoCompletion } from '../src/todos/todo-completion.entity.js';
import { Todo } from '../src/todos/todo.entity.js';
import { User } from '../src/users/user.entity.js';
import {
  memberRequest,
  type Method,
  newClient,
  startTestApp,
} from './support/app.js';
import {
  insertAvatar,
  insertSession,
  insertUser,
  userRow,
} from './support/members.js';

// 2026-11-18(수) 서울 낮 12시
const WED_NOON = new Date('2026-11-18T03:00:00Z');
const TODAY = '2026-11-18';
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// 회원을 모습으로 구별한다
const CAT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'cat' };
const DOG_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'dog' };
const BEAR_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'bear' };
const RABBIT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'rabbit' };

type Shown = { avatar: Avatar; nickname: string | null; roomKey: string };
type RequestBody = Shown & { id: number; requestedAt: string };
type FriendsBody = {
  friends: (Shown & { lit: boolean })[];
  received: RequestBody[];
  sent: RequestBody[];
  latest: string | null;
};

describe('친구', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let requests: Repository<FriendRequest>;
  let friendships: Repository<Friendship>;
  let neighbors: Repository<UserNeighbor>;
  let client = '';
  // 테스트마다 만드는 나(나비)와 이웃 둘(곰돌이·멍멍), 내 건물에 없는 회원(토끼)과 세션 토큰.
  // 내 건물 0번 칸에 곰돌이, 1번 칸에 멍멍이 산다
  let me = 0;
  let token = '';
  let bear = 0;
  let bearToken = '';
  let dog = 0;
  let dogToken = '';
  let rabbit = 0;
  let rabbitToken = '';

  function call(
    method: Method,
    url: string,
    { body, as = token }: { body?: unknown; as?: string } = {},
  ) {
    return memberRequest(app, client, method, url, { token: as, body });
  }

  // 모습·닉네임이 있고 지금 가입했으며 서울 자정에 하루가 바뀌는 회원(이웃 후보)
  async function member(avatar: Avatar, nickname: string): Promise<number> {
    const id = await insertUser(db, {
      timeZone: 'Asia/Seoul',
      dayStartHour: 0,
      nickname,
    });
    await insertAvatar(db, id, avatar);
    return id;
  }

  // 한도를 채우는 데 쓰는 회원 count명(회원 행만 있다)
  async function crowd(count: number): Promise<number[]> {
    const { identifiers } = await users.insert(
      Array.from({ length: count }, () => userRow()),
    );
    return identifiers.map((i) => i.id as number);
  }

  function session(userId: number): Promise<string> {
    return insertSession(db, userId);
  }

  // 둘을 바로 친구로 잇는다. a가 먼저 신청한 사람이다
  async function befriend(a: number, b: number, createdAt = new Date()) {
    await friendships.insert([
      { userId: a, friendId: b, createdAt, accepted: true },
      { userId: b, friendId: a, createdAt, accepted: false },
    ]);
  }

  // 그 회원의 방 열쇠
  async function key(userId: number): Promise<string> {
    return (await users.findOneByOrFail({ id: userId })).roomKey;
  }

  // 방 화면의 친구 버튼. 열쇠로 가리키면 그 회원의 방이다
  async function request(
    target: { slot: number } | { member: number },
    as = token,
  ) {
    const url =
      'slot' in target
        ? `/me/neighbors/${target.slot}/friend-request`
        : `/rooms/${await key(target.member)}/friend-request`;
    return call('PUT', url, { as });
  }

  async function requested(
    target: { slot: number } | { member: number },
    as = token,
  ): Promise<'sent' | 'friends'> {
    const res = await request(target, as);
    expect(res.statusCode, res.body).toBe(200);
    return res.json<{ status: 'sent' | 'friends' }>().status;
  }

  async function list(as = token): Promise<FriendsBody> {
    const res = await call('GET', '/me/friends', { as });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<FriendsBody>();
  }

  // 방 화면에서 본 나와 그 회원 사이
  async function relation(owner: number, as = token): Promise<string> {
    const res = await call('POST', `/rooms/${await key(owner)}/visits`, { as });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<{ friend: string }>().friend;
  }

  async function act(
    action: 'accept' | 'reject' | 'cancel',
    id: number,
    as = token,
  ) {
    return action === 'cancel'
      ? call('DELETE', `/me/friend-requests/${id}`, { as })
      : call('POST', `/me/friend-requests/${id}/${action}`, { as });
  }

  // 신청한 사람 → 받은 사람과, 거절(R)·취소(C)
  const requestRows = async () =>
    (await requests.find({ order: { id: 'ASC' } })).map(
      (r) =>
        `${r.requesterId}→${r.recipientId}` +
        (r.rejectedAt ? 'R' : '') +
        (r.canceledAt ? 'C' : ''),
    );

  // 회원 → 친구와, 그 회원의 신청을 받아 줘서 생긴 줄(*)
  const friendRows = async () =>
    (await friendships.find({ order: { userId: 'ASC', friendId: 'ASC' } })).map(
      (f) => `${f.userId}→${f.friendId}${f.accepted ? '*' : ''}`,
    );

  // 내 정보·내 방·건물 응답의 새 친구 소식 표시
  async function news(as = token): Promise<boolean[]> {
    return Promise.all(
      ['/me', '/me/room', '/me/neighbors'].map(async (url) => {
        const res = await call('GET', url, { as });
        expect(res.statusCode, res.body).toBe(200);
        return res.json<{ friends: boolean }>().friends;
      }),
    );
  }

  async function seen(latest: string, as = token): Promise<void> {
    const res = await call('PUT', '/me/friends/seen', {
      as,
      body: { latest },
    });
    expect(res.statusCode, res.body).toBe(204);
  }

  // 오늘 할 일 하나를 끝내 창문 불을 켠다
  async function finish(userId: number): Promise<void> {
    const now = new Date();
    const { identifiers } = await db.getRepository(Todo).insert({
      userId,
      title: '물 마시기',
      date: TODAY,
      weekdays: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await db.getRepository(TodoCompletion).insert({
      todoId: identifiers[0].id as number,
      date: TODAY,
      completedAt: now,
      sameDay: true,
    });
  }

  const later = (minutes: number) =>
    vi.setSystemTime(new Date(Date.now() + minutes * MINUTE_MS));

  beforeAll(async () => {
    app = await startTestApp();
    db = app.get(DataSource);
    users = db.getRepository(User);
    requests = db.getRepository(FriendRequest);
    friendships = db.getRepository(Friendship);
    neighbors = db.getRepository(UserNeighbor);
  });

  beforeEach(async () => {
    // 날짜만 바꿔 끼우고 타이머는 그대로 둔다(DB 연결이 타이머를 쓴다)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WED_NOON);
    client = newClient();
    // 회원을 지우면 모습·세션·이웃 목록·친구·신청이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
    me = await member(CAT_GIRL, '나비');
    token = await session(me);
    bear = await member(BEAR_BOY, '곰돌이');
    bearToken = await session(bear);
    dog = await member(DOG_BOY, '멍멍');
    dogToken = await session(dog);
    rabbit = await member(RABBIT_GIRL, '토끼');
    rabbitToken = await session(rabbit);
    for (const [slot, neighborId] of [bear, dog].entries()) {
      await neighbors.insert({
        userId: me,
        slot,
        neighborId,
        createdAt: new Date(),
      });
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 모든 요청이 401이다', async () => {
    const bearKey = await key(bear);
    for (const [method, url] of [
      ['PUT', '/me/neighbors/0/friend-request'],
      ['PUT', `/rooms/${bearKey}/friend-request`],
      ['DELETE', '/me/neighbors/0/friend-request'],
      ['DELETE', `/rooms/${bearKey}/friend-request`],
      ['GET', '/me/friends'],
      ['PUT', '/me/friends/seen'],
      ['DELETE', `/me/friends/${bearKey}`],
      ['POST', '/me/friend-requests/1/accept'],
      ['POST', '/me/friend-requests/1/reject'],
      ['DELETE', '/me/friend-requests/1'],
    ] as const) {
      const res = await call(method, url, {
        as: 'not-a-session',
        body: { latest: WED_NOON.toISOString() },
      });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
    expect(await requestRows()).toEqual([]);
  });

  it('건물 칸으로 신청하면 나에게는 보낸 신청, 상대에게는 받은 신청이고, 다시 보내도 처음 신청한 때 그대로 한 줄이다', async () => {
    const res = await request({ slot: 0 });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ status: 'sent' });
    later(5);
    expect(await requested({ slot: 0 })).toBe('sent');
    expect(await requests.find()).toEqual([
      {
        id: expect.any(Number),
        requesterId: me,
        recipientId: bear,
        requestedAt: WED_NOON,
        rejectedAt: null,
        canceledAt: null,
      },
    ]);
    const [{ id }] = await requests.find();

    const friendsRes = await call('GET', '/me/friends');
    expect(friendsRes.headers['cache-control']).toBe('no-store');
    // 회원 번호는 주지 않는다
    expect(friendsRes.json()).toEqual({
      friends: [],
      received: [],
      sent: [
        {
          id,
          avatar: BEAR_BOY,
          nickname: '곰돌이',
          roomKey: await key(bear),
          requestedAt: WED_NOON.toISOString(),
        },
      ],
      latest: null,
    });
    expect(await list(bearToken)).toEqual({
      friends: [],
      received: [
        {
          id,
          avatar: CAT_GIRL,
          nickname: '나비',
          roomKey: await key(me),
          requestedAt: WED_NOON.toISOString(),
        },
      ],
      sent: [],
      latest: WED_NOON.toISOString(),
    });
    expect(await relation(bear)).toBe('sent');
    expect(await relation(me, bearToken)).toBe('received');
    expect(await relation(me, dogToken)).toBe('none');
  });

  it('방 열쇠로도 신청하고, 상대가 이미 나에게 신청했으면 바로 친구가 되며 먼저 신청한 사람만 새 친구 소식을 받는다', async () => {
    // 토끼는 내 건물에 없다
    expect(await requested({ member: rabbit })).toBe('sent');
    later(1);
    expect(await requested({ member: me }, rabbitToken)).toBe('friends');
    expect(await friendRows()).toEqual([`${me}→${rabbit}*`, `${rabbit}→${me}`]);
    expect((await friendships.find()).map((f) => f.createdAt)).toEqual([
      new Date(WED_NOON.getTime() + MINUTE_MS),
      new Date(WED_NOON.getTime() + MINUTE_MS),
    ]);
    expect(await requestRows()).toEqual([]);
    expect(await relation(rabbit)).toBe('friends');
    expect(await relation(me, rabbitToken)).toBe('friends');
    expect(await news()).toEqual([true, true, true]);
    expect(await news(rabbitToken)).toEqual([false, false, false]);
    // 이미 친구면 결과가 같다
    expect(await requested({ member: me }, rabbitToken)).toBe('friends');
    expect(await requested({ member: rabbit })).toBe('friends');
    expect(await friendRows()).toEqual([`${me}→${rabbit}*`, `${rabbit}→${me}`]);
  });

  it('받은 신청을 받아 주면 친구가 되고 신청 줄이 지워지며, 다시 받아 주면 404다', async () => {
    await requested({ slot: 0 });
    const [{ id }] = (await list(bearToken)).received;
    later(10);
    const res = await act('accept', id, bearToken);
    expect(res.statusCode, res.body).toBe(204);
    expect(res.body).toBe('');
    expect(await friendRows()).toEqual([`${me}→${bear}*`, `${bear}→${me}`]);
    expect(await requestRows()).toEqual([]);
    expect((await act('accept', id, bearToken)).statusCode).toBe(404);
    const accepted = new Date(WED_NOON.getTime() + 10 * MINUTE_MS);
    expect(await list()).toEqual({
      friends: [
        {
          avatar: BEAR_BOY,
          nickname: '곰돌이',
          roomKey: await key(bear),
          lit: false,
        },
      ],
      received: [],
      sent: [],
      latest: accepted.toISOString(),
    });
    // 받아 준 사람에게는 소식이 아니다
    expect((await list(bearToken)).latest).toBeNull();
  });

  it('거절하면 받은 사람에게서만 사라지고, 신청한 사람이 취소하고 다시 보내도 받은 사람에게는 보이지 않는다', async () => {
    await requested({ slot: 0 });
    const [{ id }] = (await list(bearToken)).received;
    const res = await act('reject', id, bearToken);
    expect(res.statusCode, res.body).toBe(204);
    expect((await list(bearToken)).received).toEqual([]);
    expect(await news(bearToken)).toEqual([false, false, false]);
    expect(await relation(me, bearToken)).toBe('none');
    // 신청한 사람에게는 그대로 「신청했어요」다
    expect((await list()).sent.map((s) => s.id)).toEqual([id]);
    expect(await relation(bear)).toBe('sent');

    expect((await act('cancel', id)).statusCode).toBe(204);
    expect((await list()).sent).toEqual([]);
    expect(await relation(bear)).toBe('none');
    later(5);
    expect(await requested({ slot: 0 })).toBe('sent');
    expect(await requests.find()).toEqual([
      {
        id,
        requesterId: me,
        recipientId: bear,
        requestedAt: new Date(WED_NOON.getTime() + 5 * MINUTE_MS),
        rejectedAt: expect.any(Date),
        canceledAt: null,
      },
    ]);
    expect((await list()).sent.map((s) => s.id)).toEqual([id]);
    expect((await list(bearToken)).received).toEqual([]);
    expect(await news(bearToken)).toEqual([false, false, false]);
    // 거절한 신청은 다시 받아 주거나 거절할 수 없다
    expect((await act('accept', id, bearToken)).statusCode).toBe(404);
    expect((await act('reject', id, bearToken)).statusCode).toBe(404);
  });

  it('거절한 사람이 나중에 신청하면 바로 친구가 되고, 먼저 신청한 사람이 소식을 받는다', async () => {
    await requested({ slot: 0 });
    const [{ id }] = (await list(bearToken)).received;
    await act('reject', id, bearToken);
    expect(await requested({ member: me }, bearToken)).toBe('friends');
    expect(await friendRows()).toEqual([`${me}→${bear}*`, `${bear}→${me}`]);
    expect(await requestRows()).toEqual([]);
    expect(await news()).toEqual([true, true, true]);
  });

  it('취소하면 받은 사람에게서 사라지고, 다시 취소하거나 남의 신청을 취소하면 404다', async () => {
    await requested({ slot: 0 });
    const [{ id }] = (await list()).sent;
    expect((await act('cancel', id, bearToken)).statusCode).toBe(404);
    const res = await act('cancel', id);
    expect(res.statusCode, res.body).toBe(204);
    expect(await requestRows()).toEqual([`${me}→${bear}C`]);
    expect((await list(bearToken)).received).toEqual([]);
    expect(await news(bearToken)).toEqual([false, false, false]);
    expect(await relation(bear)).toBe('none');
    expect(await relation(me, bearToken)).toBe('none');
    expect((await act('cancel', id)).statusCode).toBe(404);
    expect((await act('accept', id, bearToken)).statusCode).toBe(404);
    // 취소한 신청은 서로 신청한 것으로 치지 않는다
    expect(await requested({ member: me }, bearToken)).toBe('sent');
    expect(await requestRows()).toEqual([`${me}→${bear}C`, `${bear}→${me}`]);
  });

  it('방 화면(건물 칸·방 열쇠)에서 보낸 신청을 취소하고, 보낸 신청이 없으면 404다', async () => {
    await requested({ slot: 0 });
    let res = await call('DELETE', '/me/neighbors/0/friend-request');
    expect(res.statusCode, res.body).toBe(204);
    expect(await requestRows()).toEqual([`${me}→${bear}C`]);
    expect((await list(bearToken)).received).toEqual([]);
    expect(await relation(bear)).toBe('none');
    res = await call('DELETE', '/me/neighbors/0/friend-request');
    expect(res.statusCode).toBe(404);

    // 다시 보내면 같은 줄이 살아나고, 열쇠로도 취소한다
    expect(await requested({ member: bear })).toBe('sent');
    res = await call('DELETE', `/rooms/${await key(bear)}/friend-request`);
    expect(res.statusCode, res.body).toBe(204);
    expect(await relation(bear)).toBe('none');

    // 상대가 보낸 신청은 내가 방 화면에서 취소할 수 없다
    expect(await requested({ member: me }, bearToken)).toBe('sent');
    res = await call('DELETE', `/rooms/${await key(bear)}/friend-request`);
    expect(res.statusCode).toBe(404);
    expect(await relation(bear)).toBe('received');
  });

  it('없는 자리·내 방·남의 신청·형식이 틀린 번호는 404다', async () => {
    // 빈 칸, 칸 범위 밖, 형식이 틀린 열쇠, 맞는 회원이 없는 열쇠, 내 열쇠
    for (const url of [
      '/me/neighbors/5/friend-request',
      '/me/neighbors/99/friend-request',
      '/rooms/short/friend-request',
      '/rooms/AAAAAAAAAAAAAAAA/friend-request',
      `/rooms/${await key(me)}/friend-request`,
    ]) {
      const res = await call('PUT', url);
      expect(res.statusCode, url).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
    // 멍멍이 곰돌이에게 보낸 신청은 내 것이 아니다
    await requested({ member: bear }, dogToken);
    const [{ id }] = await requests.find();
    for (const action of ['accept', 'reject', 'cancel'] as const) {
      expect((await act(action, id)).statusCode, action).toBe(404);
      expect((await act(action, id + 1000)).statusCode, action).toBe(404);
    }
    for (const bad of ['abc', '0', '1.5']) {
      expect(
        (await call('POST', `/me/friend-requests/${bad}/accept`)).statusCode,
      ).toBe(404);
    }
    expect(await requestRows()).toEqual([`${dog}→${bear}`]);
  });

  it('친구를 끊으면 두 줄이 지워지고 상대에게 알리지 않으며 다시 신청할 수 있고, 친구가 아니면 404다', async () => {
    await befriend(me, bear);
    await befriend(dog, rabbit);
    const res = await call('DELETE', `/me/friends/${await key(bear)}`);
    expect(res.statusCode, res.body).toBe(204);
    expect(await friendRows()).toEqual([
      `${dog}→${rabbit}*`,
      `${rabbit}→${dog}`,
    ]);
    for (const url of [
      `/me/friends/${await key(bear)}`,
      `/me/friends/${await key(rabbit)}`,
      `/me/friends/${await key(me)}`,
      '/me/friends/short',
    ]) {
      expect((await call('DELETE', url)).statusCode, url).toBe(404);
    }
    expect(await news(bearToken)).toEqual([false, false, false]);
    expect(await requested({ slot: 0 })).toBe('sent');
  });

  it('친구가 한도면 신청·받아 주기가 409 friend-limit이고, 상대가 한도면 409 their-friend-limit이다', async () => {
    const mine = await crowd(FRIEND_LIMIT);
    for (const id of mine) await befriend(me, id);
    let res = await request({ slot: 0 });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'friend-limit' });
    expect(await requestRows()).toEqual([]);

    // 받은 신청은 쌓이지만 받아 줄 수 없고, 서로 신청한 것으로 친구가 되지도 않는다
    expect(await requested({ member: me }, bearToken)).toBe('sent');
    const [{ id }] = (await list()).received;
    res = await act('accept', id);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'friend-limit' });
    res = await request({ slot: 0 });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'friend-limit' });

    // 내가 한 자리를 비워도 곰돌이가 한도면 친구가 되지 않는다
    await friendships.delete({ userId: me, friendId: mine[0] });
    await friendships.delete({ userId: mine[0], friendId: me });
    const theirs = await crowd(FRIEND_LIMIT);
    for (const other of theirs) await befriend(bear, other);
    res = await act('accept', id);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'their-friend-limit' });
    res = await request({ slot: 0 });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'their-friend-limit' });
    expect(await requestRows()).toEqual([`${bear}→${me}`]);
    expect(await friendships.countBy({ userId: me })).toBe(FRIEND_LIMIT - 1);

    // 곰돌이가 한 자리를 비우면 받아 줄 수 있다
    await friendships.delete({ userId: bear, friendId: theirs[0] });
    expect((await act('accept', id)).statusCode).toBe(204);
    expect(await friendships.countBy({ userId: me })).toBe(FRIEND_LIMIT);
  });

  it('24시간에 보낸 사람 수가 한도면 429이고(취소한 신청도 센다) 같은 사람에게 다시 보내는 것은 새로 세지 않는다', async () => {
    const others = await crowd(FRIEND_REQUEST_DAILY_LIMIT);
    const earlier = new Date(WED_NOON.getTime() - 23 * HOUR_MS);
    // 앞의 절반은 취소했고, 처음 둘은 거절당하고 취소했다
    await requests.insert(
      others.map((recipientId, i) => ({
        requesterId: me,
        recipientId,
        requestedAt: earlier,
        rejectedAt: i < 2 ? earlier : null,
        canceledAt: i < others.length / 2 ? earlier : null,
      })),
    );
    let res = await request({ slot: 0 });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'daily-limit' });
    // 이미 센 사람에게 다시 보내는 것은 된다(취소한 줄을 되살린다)
    expect(await requested({ member: others[5] })).toBe('sent');
    expect(await requests.countBy({ requesterId: me })).toBe(others.length);

    // 처음 신청이 24시간을 넘기면 다시 보낼 수 있다
    later(60);
    expect(await requested({ slot: 0 })).toBe('sent');
    res = await request({ slot: 1 });
    expect(res.statusCode).toBe(200);
  });

  it('한 시간마다 정리가 24시간 지난, 거절되지 않고 취소된 신청만 지운다', async () => {
    const others = await crowd(5);
    const old = new Date(WED_NOON.getTime() - 24 * HOUR_MS);
    const recent = new Date(WED_NOON.getTime() - 23 * HOUR_MS);
    // 지울 줄 하나, 남길 줄(덜 지난 취소, 거절하고 취소, 거절, 살아 있는 신청) 넷
    await requests.insert(
      [
        { canceledAt: old, rejectedAt: null, requestedAt: old },
        { canceledAt: recent, rejectedAt: null, requestedAt: recent },
        { canceledAt: old, rejectedAt: old, requestedAt: old },
        { canceledAt: null, rejectedAt: old, requestedAt: old },
        { canceledAt: null, rejectedAt: null, requestedAt: old },
      ].map((row, i) => ({ requesterId: me, recipientId: others[i], ...row })),
    );
    await app.get(CleanupService).run(new Date());
    expect(await requestRows()).toEqual([
      `${me}→${others[1]}C`,
      `${me}→${others[2]}RC`,
      `${me}→${others[3]}R`,
      `${me}→${others[4]}`,
    ]);
  });

  it('차단하면 둘 사이의 친구를 끊고 살아 있는 신청을 취소하며(거절 기억은 남긴다), 풀어도 돌아오지 않는다', async () => {
    await befriend(me, bear);
    await requested({ slot: 1 });
    // 멍멍이 나에게 보낸 신청을 내가 거절한 줄도 있다
    await requests.insert({
      requesterId: dog,
      recipientId: me,
      requestedAt: new Date(),
      rejectedAt: new Date(),
      canceledAt: null,
    });
    // 다른 사이의 친구와 신청은 그대로다
    await befriend(dog, rabbit);
    await requested({ member: bear }, rabbitToken);
    // 거절당한 신청은 멍멍에게 「신청했어요」로 보인다
    expect((await list(dogToken)).sent).toHaveLength(1);

    for (const body of [{ slot: 0 }, { slot: 1 }]) {
      const res = await call('POST', '/me/blocks', { body });
      expect(res.statusCode, res.body).toBe(204);
    }
    expect(await friendRows()).toEqual([
      `${dog}→${rabbit}*`,
      `${rabbit}→${dog}`,
    ]);
    expect(await requestRows()).toEqual([
      `${me}→${dog}C`,
      `${dog}→${me}R`,
      `${rabbit}→${bear}`,
    ]);
    // 차단한 사이에는 신청할 수 없고, 남은 거절된 신청도 멍멍의 목록에 보이지 않는다
    expect((await request({ member: me }, bearToken)).statusCode).toBe(404);
    expect((await list(dogToken)).sent).toEqual([]);

    const blocked = await call('GET', '/me/blocks');
    for (const { id } of blocked.json<{ blocks: { id: number }[] }>().blocks) {
      expect((await call('DELETE', `/me/blocks/${id}`)).statusCode).toBe(204);
    }
    expect(await friendRows()).toEqual([
      `${dog}→${rabbit}*`,
      `${rabbit}→${dog}`,
    ]);
    expect(await relation(bear)).toBe('none');
    expect(await relation(dog)).toBe('none');
    // 차단을 풀고 멍멍이 다시 신청해도 거절한 나에게는 뜨지 않는다
    expect(await requested({ member: me }, dogToken)).toBe('sent');
    expect((await list()).received).toEqual([]);
    expect(await news()).toEqual([false, false, false]);
  });

  it('차단으로 취소된 신청도 24시간 신청 수에 세서, 보내고 차단했다 풀어도 한도를 피하지 못한다', async () => {
    const others = await crowd(FRIEND_REQUEST_DAILY_LIMIT - 1);
    await requests.insert(
      others.map((recipientId) => ({
        requesterId: me,
        recipientId,
        requestedAt: new Date(),
        rejectedAt: null,
        canceledAt: null,
      })),
    );
    expect(await requested({ slot: 1 })).toBe('sent');
    const res = await call('POST', '/me/blocks', { body: { slot: 1 } });
    expect(res.statusCode, res.body).toBe(204);
    const [{ id }] = (await call('GET', '/me/blocks')).json<{
      blocks: { id: number }[];
    }>().blocks;
    expect((await call('DELETE', `/me/blocks/${id}`)).statusCode).toBe(204);

    const limited = await request({ slot: 0 });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({ error: 'daily-limit' });
  });

  it('친구는 건물 후보가 아니라서, 친구가 된 이웃은 다음에 건물을 볼 때 빠진다', async () => {
    await neighbors.insert({
      userId: bear,
      slot: 0,
      neighborId: me,
      createdAt: new Date(),
    });
    await requested({ slot: 0 });
    expect(await requested({ member: me }, bearToken)).toBe('friends');
    for (const [userId, as] of [
      [me, token],
      [bear, bearToken],
    ] as const) {
      const res = await call('GET', '/me/neighbors', { as });
      expect(res.statusCode, res.body).toBe(200);
      const placed = (await neighbors.findBy({ userId })).map(
        (n) => n.neighborId,
      );
      expect(placed).not.toContain(userId === me ? bear : me);
    }
    expect(
      (await neighbors.findBy({ userId: me })).map((n) => n.neighborId),
    ).toContain(dog);
    // 새로 고를 때도 친구는 들어오지 않는다
    const res = await call('POST', '/me/neighbors/refresh');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<{ friends: boolean }>().friends).toBe(true);
    expect(
      (await neighbors.findBy({ userId: me })).map((n) => n.neighborId),
    ).not.toContain(bear);
  });

  it('새 친구 소식은 받은 신청과 내 신청을 받아 준 친구이고, 본 시각을 남기면 꺼진다', async () => {
    expect(await news()).toEqual([false, false, false]);
    expect(await requested({ member: me }, bearToken)).toBe('sent');
    expect(await news()).toEqual([true, true, true]);
    expect(await news(bearToken)).toEqual([false, false, false]);

    const { received, latest } = await list();
    expect(latest).toBe(WED_NOON.toISOString());
    // 목록을 보기만 해서는 꺼지지 않는다
    expect(await news()).toEqual([true, true, true]);
    await seen(latest ?? '');
    expect(await news()).toEqual([false, false, false]);

    // 내가 받아 준 것은 내 소식이 아니고, 곰돌이의 소식이다
    later(1);
    await act('accept', received[0].id);
    expect(await news()).toEqual([false, false, false]);
    expect(await news(bearToken)).toEqual([true, true, true]);
    const bearLatest = (await list(bearToken)).latest ?? '';
    expect(bearLatest).toBe(
      new Date(WED_NOON.getTime() + MINUTE_MS).toISOString(),
    );
    // 이미 남긴 값보다 이른 값은 무시한다
    await seen(bearLatest, bearToken);
    await seen(WED_NOON.toISOString(), bearToken);
    expect(await news(bearToken)).toEqual([false, false, false]);

    // 지금보다 늦은 값은 지금으로 줄여서 그 뒤의 소식은 새 소식이다
    await seen('2030-01-01T00:00:00.000Z');
    later(1);
    expect(await requested({ member: me }, dogToken)).toBe('sent');
    expect(await news()).toEqual([true, true, true]);

    for (const body of [{}, { latest: 'yesterday' }, { latest: 1 }]) {
      const res = await call('PUT', '/me/friends/seen', { body });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
  });

  it('친구 목록은 불 켜진 친구 먼저, 그다음 늦게 친구가 된 순이다', async () => {
    await befriend(me, bear, new Date(WED_NOON.getTime() - 3 * HOUR_MS));
    await befriend(dog, me, new Date(WED_NOON.getTime() - 2 * HOUR_MS));
    await befriend(me, rabbit, new Date(WED_NOON.getTime() - HOUR_MS));
    await finish(bear);
    const { friends } = await list();
    expect(friends.map((f) => [f.nickname, f.lit])).toEqual([
      ['곰돌이', true],
      ['토끼', false],
      ['멍멍', false],
    ]);
    expect(friends[1]).toEqual({
      avatar: RABBIT_GIRL,
      nickname: '토끼',
      roomKey: await key(rabbit),
      lit: false,
    });
  });

  it('탈퇴하면 그 회원의 친구와 신청이 같이 지워진다', async () => {
    await befriend(me, bear);
    await requested({ member: bear }, dogToken);
    await requested({ member: rabbit }, bearToken);
    expect(await requested({ member: dog })).toBe('sent');
    expect((await call('DELETE', '/me', { as: bearToken })).statusCode).toBe(
      204,
    );
    expect(await friendRows()).toEqual([]);
    expect(await requestRows()).toEqual([`${me}→${dog}`]);
    expect((await list()).friends).toEqual([]);
  });
});
