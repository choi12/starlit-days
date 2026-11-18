// 실제 MySQL로 핸들(@아이디) 검색이 정확히 같은 다른 회원 한 명의 모습·닉네임·방 열쇠만 주고,
// 없는 핸들·내 핸들·차단한 사이·모습이 없는 회원은 찾지 못하는 것을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { type Avatar, DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { UserBlock } from '../src/blocks/user-block.entity.js';
import { hashToken, newToken } from '../src/common/tokens.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { UserSuspension } from '../src/users/user-suspension.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

const CAT_GIRL: Avatar = { ...DEFAULT_AVATARS.f, pet: 'cat' };
const BEAR_BOY: Avatar = { ...DEFAULT_AVATARS.m, pet: 'bear' };
const DAY_MS = 24 * 60 * 60_000;

describe('핸들 검색', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let blocks: Repository<UserBlock>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 테스트마다 만드는 나(나비, 핸들 nabi)와 곰돌이(핸들 bear_cub)
  let me = 0;
  let token = '';
  let bear = 0;

  // as가 null이면 토큰 없이 부른다
  function find(handle: string, as: string | null = token) {
    return app.inject({
      method: 'GET',
      url: `/handles/${encodeURIComponent(handle)}`,
      headers: as === null ? {} : { authorization: `Bearer ${as}` },
      remoteAddress: client,
    });
  }

  // avatar가 없으면 모습을 고르기 전인 회원이다
  async function member(
    handle: string,
    nickname: string | null,
    avatar?: Avatar,
  ): Promise<number> {
    const now = new Date();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      roomKey: newRoomKey(),
      handle,
      lastLoginAt: now,
      nickname,
    });
    const id = identifiers[0].id as number;
    if (avatar)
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
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 회원에 딸린 줄이 외래 키로 같이 지워진다. 정지 기록은 회원 번호만 비어 남는다
    await db.createQueryBuilder().delete().from(UserSuspension).execute();
    await db.createQueryBuilder().delete().from(User).execute();
    me = await member('nabi', '나비', CAT_GIRL);
    token = await session(me);
    bear = await member('bear_cub', '곰돌이', BEAR_BOY);
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('핸들이 같은 회원의 모습·닉네임·방 열쇠만 주고, 앞의 @와 대소문자는 무시한다', async () => {
    const { roomKey } = await users.findOneByOrFail({ id: bear });
    for (const handle of ['bear_cub', '@bear_cub', 'Bear_Cub', ' @BEAR_CUB ']) {
      const res = await find(handle);
      expect(res.statusCode, handle).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      // 핸들과 회원 번호는 주지 않는다
      expect(res.json()).toEqual({
        avatar: BEAR_BOY,
        nickname: '곰돌이',
        roomKey,
      });
    }
  });

  it('비슷한 핸들은 찾지 않는다', async () => {
    for (const handle of ['bear', 'bear_cu', 'bear_cub1', 'bearcub'])
      expect((await find(handle)).statusCode, handle).toBe(404);
  });

  it('없는 핸들, 규칙에 맞지 않는 핸들, 내 핸들은 404 not-found다', async () => {
    for (const handle of ['nobody', 'ab', 'bear.cub', '곰돌이곰돌', 'nabi']) {
      const res = await find(handle);
      expect(res.statusCode, handle).toBe(404);
      expect(res.json()).toEqual({ error: 'not-found' });
    }
  });

  it('어느 쪽이든 차단했으면 404이고, 풀면 다시 찾는다', async () => {
    for (const [blockerId, blockedId] of [
      [me, bear],
      [bear, me],
    ]) {
      await blocks.insert({ blockerId, blockedId, createdAt: new Date() });
      expect((await find('bear_cub')).statusCode).toBe(404);
      await blocks.delete({ blockerId, blockedId });
      expect((await find('bear_cub')).statusCode).toBe(200);
    }
  });

  it('모습을 고르기 전인 회원은 404이고, 닉네임이 없는 회원은 닉네임 없이 찾는다', async () => {
    await member('no_avatar', null);
    expect((await find('no_avatar')).statusCode).toBe(404);

    await member('no_name', null, CAT_GIRL);
    const res = await find('no_name');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ nickname: null });
  });

  // 정지된 회원은 다른 회원에게 그대로 보인다
  it('정지 중인 회원도 찾는다', async () => {
    const now = Date.now();
    await db.getRepository(UserSuspension).insert({
      userId: bear,
      reason: 'harassment',
      startsAt: new Date(now),
      endsAt: new Date(now + 7 * DAY_MS),
      createdBy: '운영자',
    });
    expect((await find('bear_cub')).statusCode).toBe(200);
  });

  it('토큰이 없거나 모르는 토큰이면 401이다', async () => {
    for (const as of [null, 'unknown-token'])
      expect((await find('bear_cub', as)).statusCode).toBe(401);
  });

  it('서버가 만든 핸들로도 찾는다', async () => {
    const handle = newHandle();
    await users.update({ id: bear }, { handle });
    expect((await find(`@${handle}`)).statusCode).toBe(200);
  });
});
