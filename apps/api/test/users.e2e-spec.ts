// 실제 MySQL과 테스트용 서명 키로 앱 구글 로그인·가입·세션 시간 제한·로그아웃·나와 펫 모습·펫 이름·닉네임과 이용 규칙 동의·핸들·하루 시각·계정 삭제를 확인한다
import { ConfigService } from '@nestjs/config';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { GoogleIdTokenVerifier } from '../src/users/google-id-token.verifier.js';
import { UserAvatar } from '../src/users/user-avatar.entity.js';
import { UserPetName } from '../src/users/user-pet-name.entity.js';
import { UserRuleAgreement } from '../src/users/user-rule-agreement.entity.js';
import { User } from '../src/users/user.entity.js';
import { UserIdentity } from '../src/users/user-identity.entity.js';
import { UserSession } from '../src/users/user-session.entity.js';
import { USER_SESSION_MS } from '../src/users/user-sessions.service.js';
import { hashToken } from '../src/common/tokens.js';
import {
  type Claims,
  GoogleTokenSigner,
  verifierFor,
} from './support/google-id-tokens.js';

type AuthBody = { status: string; token?: string };

describe('앱 구글 로그인', () => {
  const google = new GoogleTokenSigner();
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let identities: Repository<UserIdentity>;
  let sessions: Repository<UserSession>;
  let avatars: Repository<UserAvatar>;
  let petNames: Repository<UserPetName>;
  let agreements: Repository<UserRuleAgreement>;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';

  function call(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    { body, token }: { body?: unknown; token?: string } = {},
  ) {
    return app.inject({
      method,
      url,
      headers: {
        ...(token !== undefined && { authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      payload: body === undefined ? undefined : JSON.stringify(body),
      remoteAddress: client,
    });
  }

  function login(sub: string, claims?: Claims) {
    return call('POST', '/auth/google', {
      body: { idToken: google.idToken(sub, claims) },
    });
  }

  function signup(sub: string, claims?: Claims) {
    return call('POST', '/auth/google/signup', {
      body: { idToken: google.idToken(sub, claims), ageConfirmed: true },
    });
  }

  async function signedUp(sub: string): Promise<string> {
    const res = await signup(sub);
    expect(res.statusCode).toBe(200);
    return res.json<AuthBody>().token!;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GoogleIdTokenVerifier)
      .useFactory({ factory: verifierFor(google), inject: [ConfigService] })
      .compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(
      new NodeAdapter(nodeAdapterOptions),
    );
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    users = db.getRepository(User);
    identities = db.getRepository(UserIdentity);
    sessions = db.getRepository(UserSession);
    avatars = db.getRepository(UserAvatar);
    petNames = db.getRepository(UserPetName);
    agreements = db.getRepository(UserRuleAgreement);
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
    // 회원을 지우면 로그인 수단·세션이 외래 키로 같이 지워진다
    await db.createQueryBuilder().delete().from(User).execute();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('처음 로그인하면 아무것도 저장하지 않고 가입이 필요하다고 답한다', async () => {
    const res = await login('google-1');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'signup-required' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(await users.count()).toBe(0);
    expect(await identities.count()).toBe(0);
  });

  it('만 14세 이상을 확인하지 않은 가입은 거절하고 아무것도 저장하지 않는다', async () => {
    for (const body of [
      { idToken: google.idToken('google-1') },
      { idToken: google.idToken('google-1'), ageConfirmed: false },
      { idToken: google.idToken('google-1'), ageConfirmed: 'true' },
    ]) {
      const res = await call('POST', '/auth/google/signup', { body });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await users.count()).toBe(0);
  });

  it('가입하면 회원(무작위 방 열쇠·핸들과 함께)·구글 계정·세션을 만들고, 그 토큰으로 내 정보를 받는다', async () => {
    const before = Date.now();
    const res = await signup('google-1');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const { status, token } = res.json<AuthBody>();
    expect(status).toBe('signed-in');
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const [user] = await users.find();
    expect(user.ageConfirmedAt.getTime()).toBeGreaterThanOrEqual(before - 1);
    expect(user.lastLoginAt).toEqual(user.createdAt);
    expect(user.roomKey).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(user.handle).toMatch(/^user_[0-9a-f]{10}$/);
    expect(await identities.find()).toEqual([
      expect.objectContaining({
        provider: 'google',
        subject: 'google-1',
        userId: user.id,
      }),
    ]);
    // DB에는 토큰이 아니라 해시만 있다
    expect(await sessions.find()).toEqual([
      expect.objectContaining({
        tokenHash: hashToken(token!),
        userId: user.id,
      }),
    ]);

    const me = await call('GET', '/me', { token });
    expect(me.statusCode).toBe(200);
    expect(me.headers['cache-control']).toBe('no-store');
    // 아직 나·펫 모습과 하루가 바뀌는 시각을 고르지 않았고, 닉네임·이용 규칙 동의도 없고, 펫 이름을 물은 적도 없다.
    // 구글로 가입한 실제 회원이라 체험 마을(demo)이 없다
    expect(me.json()).toEqual({
      id: user.id,
      createdAt: user.createdAt.toISOString(),
      avatar: null,
      nickname: null,
      nicknameRemoved: false,
      rulesVersion: null,
      handle: user.handle,
      suspension: null,
      petNames: {},
      dayStartHour: null,
      timeZone: null,
      friends: false,
      demo: null,
    });

    // 다른 회원은 다른 열쇠·핸들을 받는다. 방 열쇠는 내 정보에 넣지 않는다
    expect((await signup('google-2')).statusCode).toBe(200);
    const all = await users.find();
    expect(new Set(all.map((u) => u.roomKey)).size).toBe(2);
    expect(new Set(all.map((u) => u.handle)).size).toBe(2);
  });

  it('나·펫 모습을 고르면 저장하고 내 정보에 담는다', async () => {
    const token = await signedUp('google-1');
    const res = await call('PUT', '/me/avatar', {
      token,
      body: { ...DEFAULT_AVATARS.f, extra: 'ignored' },
    });
    expect(res.statusCode).toBe(204);
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      avatar: DEFAULT_AVATARS.f,
    });
    const [row] = await avatars.find();
    expect(row.userId).toBe((await users.find())[0].id);
    expect(row.updatedAt).toEqual(row.createdAt);
  });

  it('모습을 다시 고르면 행 하나를 바꾸고 처음 고른 때는 둔다', async () => {
    const token = await signedUp('google-1');
    await call('PUT', '/me/avatar', { token, body: DEFAULT_AVATARS.f });
    const first = new Date('2026-11-01T00:00:00Z');
    const [user] = await users.find();
    await avatars.update(
      { userId: user.id },
      { createdAt: first, updatedAt: first },
    );

    const changed = {
      ...DEFAULT_AVATARS.m,
      skin: 'tone4',
      shoes: 'loafers',
      pet: 'rabbit',
    };
    const res = await call('PUT', '/me/avatar', { token, body: changed });
    expect(res.statusCode).toBe(204);
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      avatar: changed,
    });
    const rows = await avatars.find();
    expect(rows).toHaveLength(1);
    expect(rows[0].createdAt).toEqual(first);
    expect(rows[0].updatedAt.getTime()).toBeGreaterThan(first.getTime());
  });

  it('틀린 모습은 400이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    const m = DEFAULT_AVATARS.m;
    for (const body of [
      undefined,
      {},
      { ...m, hair: 'long' }, // 여자 머리
      { ...m, topColor: '#ffffff' },
      { ...m, pet: 'dragon' },
      { ...m, shoesColor: undefined },
      { ...m, shoes: 'heels' },
      { ...m, bottomColor: 'plum' }, // 하의에서 뺀 색
    ]) {
      const res = await call('PUT', '/me/avatar', { token, body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await avatars.count()).toBe(0);
  });

  it('토큰이 없거나 모르는 토큰이면 모습을 저장하지 않는다', async () => {
    await signedUp('google-1');
    for (const token of [undefined, 'unknown-token']) {
      const res = await call('PUT', '/me/avatar', {
        token,
        body: DEFAULT_AVATARS.m,
      });
      expect(res.statusCode).toBe(401);
    }
    expect(await avatars.count()).toBe(0);
  });

  it('펫 이름을 지으면 맞춰 저장하고, 「그대로 둘래」도 저장해 내 정보에 펫마다 담는다', async () => {
    const token = await signedUp('google-1');
    const named = await call('PUT', '/me/pet-names/cat', {
      token,
      body: { name: '  큰  나비 ', extra: 'ignored' },
    });
    expect(named.statusCode).toBe(204);
    expect(named.headers['cache-control']).toBe('no-store');
    const kept = await call('PUT', '/me/pet-names/dog', {
      token,
      body: { name: null },
    });
    expect(kept.statusCode).toBe(204);
    const other = await signedUp('google-2');
    await call('PUT', '/me/pet-names/bear', {
      token: other,
      body: { name: '곰돌' },
    });
    // 묻지 않은 펫(달곰·토끼)과 다른 회원의 펫 이름은 없다
    expect((await call('GET', '/me', { token })).json().petNames).toEqual({
      cat: '큰 나비',
      dog: null,
    });
    const { userId } = await identities.findOneByOrFail({
      subject: 'google-1',
    });
    const rows = await petNames.find({
      where: { userId },
      order: { pet: 'ASC' },
    });
    expect(rows.map(({ pet, name }) => [pet, name])).toEqual([
      ['cat', '큰 나비'],
      ['dog', null],
    ]);
    expect(rows[0].updatedAt).toEqual(rows[0].createdAt);
  });

  it('펫 이름을 다시 지으면 그 펫의 행 하나를 바꾸고 처음 답한 때는 둔다', async () => {
    const token = await signedUp('google-1');
    await call('PUT', '/me/pet-names/cat', { token, body: { name: '나비' } });
    await call('PUT', '/me/pet-names/dog', { token, body: { name: '콩떡' } });
    const first = new Date('2026-11-01T00:00:00Z');
    await petNames.update(
      { pet: 'cat' },
      { createdAt: first, updatedAt: first },
    );

    // 꾸미기에서 이름 칸을 비우면 기본 이름으로 돌아간다
    const res = await call('PUT', '/me/pet-names/cat', {
      token,
      body: { name: null },
    });
    expect(res.statusCode).toBe(204);
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      petNames: { cat: null, dog: '콩떡' },
    });
    const cat = await petNames.findOneByOrFail({ pet: 'cat' });
    expect(cat.createdAt).toEqual(first);
    expect(cat.updatedAt.getTime()).toBeGreaterThan(first.getTime());
    expect(await petNames.count()).toBe(2);
  });

  it('모르는 펫은 400 invalid-pet, 규칙에 맞지 않는 이름은 400 invalid-body이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    for (const pet of ['dragon', 'constructor', 'Cat']) {
      const res = await call('PUT', `/me/pet-names/${pet}`, {
        token,
        body: { name: '나비' },
      });
      expect(res.statusCode, pet).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-pet' });
    }
    for (const body of [
      undefined,
      {},
      { name: '' },
      { name: '   ' },
      { name: '가나다라마바사아자' },
      { name: '나비🐱' },
      { name: '\u3164' }, // 보이지 않는 한글 채움 문자
      { name: 1 },
    ]) {
      const res = await call('PUT', '/me/pet-names/cat', { token, body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await petNames.count()).toBe(0);
  });

  it('토큰이 없거나 모르는 토큰이면 펫 이름을 저장하지 않는다', async () => {
    await signedUp('google-1');
    for (const token of [undefined, 'unknown-token']) {
      const res = await call('PUT', '/me/pet-names/cat', {
        token,
        body: { name: '나비' },
      });
      expect(res.statusCode).toBe(401);
    }
    expect(await petNames.count()).toBe(0);
  });

  it('이용 규칙에 동의하고 닉네임을 지으면 맞춰 저장하고 내 정보에 담는다', async () => {
    const token = await signedUp('google-1');
    const before = Date.now();
    const agreed = await call('PUT', '/me/rules-agreement', {
      token,
      body: { version: RULES_VERSION },
    });
    expect(agreed.statusCode).toBe(204);
    expect(agreed.headers['cache-control']).toBe('no-store');
    const named = await call('PUT', '/me/nickname', {
      token,
      body: { nickname: '  별빛  나비 ', extra: 'ignored' },
    });
    expect(named.statusCode).toBe(204);
    expect(named.headers['cache-control']).toBe('no-store');

    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      nickname: '별빛 나비',
      rulesVersion: RULES_VERSION,
    });
    const [row] = await agreements.find();
    expect(row.version).toBe(RULES_VERSION);
    expect(row.agreedAt.getTime()).toBeGreaterThanOrEqual(before - 1);
  });

  it('같은 판에 다시 동의하면 처음 동의한 때 그대로이고, 내 정보에는 가장 늦게 동의한 판이 보인다', async () => {
    const token = await signedUp('google-1');
    const { userId } = await identities.findOneByOrFail({
      subject: 'google-1',
    });
    const first = new Date('2026-11-01T00:00:00Z');
    await agreements.insert({
      userId,
      version: '2026-01-01',
      agreedAt: new Date('2026-01-01T00:00:00Z'),
    });
    await agreements.insert({
      userId,
      version: RULES_VERSION,
      agreedAt: first,
    });

    const res = await call('PUT', '/me/rules-agreement', {
      token,
      body: { version: RULES_VERSION },
    });
    expect(res.statusCode).toBe(204);
    expect(
      (await agreements.findOneByOrFail({ version: RULES_VERSION })).agreedAt,
    ).toEqual(first);
    // 옛 판에 동의한 기록도 남아 있다
    expect(await agreements.count()).toBe(2);
    expect((await call('GET', '/me', { token })).json().rulesVersion).toBe(
      RULES_VERSION,
    );
  });

  it('지금 판이 아닌 이용 규칙 동의는 409 rules-outdated, 틀린 본문은 400이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    for (const version of ['2026-01-01', '', 'latest']) {
      const res = await call('PUT', '/me/rules-agreement', {
        token,
        body: { version },
      });
      expect(res.statusCode, version).toBe(409);
      expect(res.json()).toEqual({ error: 'rules-outdated' });
    }
    for (const body of [
      undefined,
      {},
      { version: 1 },
      { version: null },
      { version: `${RULES_VERSION}-long` },
    ]) {
      const res = await call('PUT', '/me/rules-agreement', { token, body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect(await agreements.count()).toBe(0);
  });

  it('지금 판의 이용 규칙에 동의하지 않았으면 닉네임은 409 rules-required이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    const res = await call('PUT', '/me/nickname', {
      token,
      body: { nickname: '별빛' },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'rules-required' });

    // 옛 판에만 동의했어도 같다
    const { userId } = await identities.findOneByOrFail({
      subject: 'google-1',
    });
    await agreements.insert({
      userId,
      version: '2026-01-01',
      agreedAt: new Date(),
    });
    const old = await call('PUT', '/me/nickname', {
      token,
      body: { nickname: '별빛' },
    });
    expect(old.statusCode).toBe(409);
    expect(old.json()).toEqual({ error: 'rules-required' });
    expect((await users.findOneByOrFail({ id: userId })).nickname).toBeNull();
  });

  it('규칙에 맞지 않는 닉네임은 400 invalid-body, 금칙어가 있으면 400 banned-word이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    await call('PUT', '/me/rules-agreement', {
      token,
      body: { version: RULES_VERSION },
    });
    for (const body of [
      undefined,
      {},
      { nickname: null },
      { nickname: '' },
      { nickname: '   ' },
      { nickname: '가나다라마바사아자' },
      { nickname: '별빛🌙' },
      { nickname: '\u3164' }, // 보이지 않는 한글 채움 문자
      { nickname: 1 },
    ]) {
      const res = await call('PUT', '/me/nickname', { token, body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    for (const nickname of ['씨발', '운 영 자', 'Starlit', '관리자']) {
      const res = await call('PUT', '/me/nickname', {
        token,
        body: { nickname },
      });
      expect(res.statusCode, nickname).toBe(400);
      expect(res.json()).toEqual({ error: 'banned-word' });
    }
    expect((await users.find())[0].nickname).toBeNull();
  });

  it('닉네임은 언제든 바꿀 수 있고 다른 회원과 겹쳐도 된다', async () => {
    const tokens = [await signedUp('google-1'), await signedUp('google-2')];
    for (const token of tokens) {
      await call('PUT', '/me/rules-agreement', {
        token,
        body: { version: RULES_VERSION },
      });
      const res = await call('PUT', '/me/nickname', {
        token,
        body: { nickname: '별빛' },
      });
      expect(res.statusCode).toBe(204);
    }
    await call('PUT', '/me/nickname', {
      token: tokens[0],
      body: { nickname: '달빛' },
    });
    expect(
      (await call('GET', '/me', { token: tokens[0] })).json().nickname,
    ).toBe('달빛');
    expect(
      (await call('GET', '/me', { token: tokens[1] })).json().nickname,
    ).toBe('별빛');
  });

  it('관리자가 닉네임을 지웠으면 내 정보에 보이고, 새 닉네임을 저장하면 꺼진다', async () => {
    const token = await signedUp('google-1');
    const { userId } = await identities.findOneByOrFail({
      subject: 'google-1',
    });
    await call('PUT', '/me/rules-agreement', {
      token,
      body: { version: RULES_VERSION },
    });
    // 관리자가 신고를 처리하며 지운 상태
    await users.update(
      { id: userId },
      { nickname: null, nicknameRemoved: true },
    );
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      nickname: null,
      nicknameRemoved: true,
    });

    const res = await call('PUT', '/me/nickname', {
      token,
      body: { nickname: '새 별빛' },
    });
    expect(res.statusCode).toBe(204);
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      nickname: '새 별빛',
      nicknameRemoved: false,
    });
  });

  it('토큰이 없거나 모르는 토큰이면 이용 규칙 동의와 닉네임을 저장하지 않는다', async () => {
    await signedUp('google-1');
    for (const token of [undefined, 'unknown-token']) {
      const agreed = await call('PUT', '/me/rules-agreement', {
        token,
        body: { version: RULES_VERSION },
      });
      expect(agreed.statusCode).toBe(401);
      const named = await call('PUT', '/me/nickname', {
        token,
        body: { nickname: '별빛' },
      });
      expect(named.statusCode).toBe(401);
    }
    expect(await agreements.count()).toBe(0);
    expect((await users.find())[0].nickname).toBeNull();
  });

  // 핸들은 다른 회원에게 보이지 않아 이용 규칙 동의를 묻지 않는다(가입만 한 회원도 바꾼다)
  it('핸들을 바꾸면 앞의 @를 떼고 소문자로 맞춰 저장하고 내 정보에 담는다', async () => {
    const token = await signedUp('google-1');
    const res = await call('PUT', '/me/handle', {
      token,
      body: { handle: ' @Moon_Light7 ' },
    });
    expect(res.statusCode).toBe(204);
    expect((await call('GET', '/me', { token })).json().handle).toBe(
      'moon_light7',
    );
  });

  it('규칙에 맞지 않는 핸들은 400 invalid-body, 금칙어가 있으면(밑줄은 지우고 본다) 400 banned-word이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    const [{ handle }] = await users.find();
    for (const body of [
      { handle: 'abc' },
      { handle: 'a'.repeat(16) },
      { handle: 'moon.light' },
      { handle: '별빛별빛' },
      { handle: 1234 },
      {},
    ]) {
      const res = await call('PUT', '/me/handle', { token, body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    for (const banned of [
      'Starlit_Days',
      'star_lit',
      'ad_min',
      'admin',
      'f_u_c_k',
    ]) {
      const res = await call('PUT', '/me/handle', {
        token,
        body: { handle: banned },
      });
      expect(res.statusCode, banned).toBe(400);
      expect(res.json()).toEqual({ error: 'banned-word' });
    }
    expect((await users.find())[0].handle).toBe(handle);
  });

  it('다른 회원이 쓰는 핸들은 409 handle-taken이고, 지금 핸들 그대로는 204, 바꾼 옛 핸들은 다른 회원이 바로 쓴다', async () => {
    const [moon, sun] = [
      await signedUp('google-1'),
      await signedUp('google-2'),
    ];
    const save = (token: string, handle: string) =>
      call('PUT', '/me/handle', { token, body: { handle } });
    expect((await save(moon, 'moonlight')).statusCode).toBe(204);

    const taken = await save(sun, 'MoonLight');
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ error: 'handle-taken' });
    expect((await save(moon, 'moonlight')).statusCode).toBe(204);

    expect((await save(moon, 'sunlight')).statusCode).toBe(204);
    expect((await save(sun, 'moonlight')).statusCode).toBe(204);
    expect((await call('GET', '/me', { token: sun })).json().handle).toBe(
      'moonlight',
    );
  });

  it('토큰이 없거나 모르는 토큰이면 핸들을 저장하지 않는다', async () => {
    await signedUp('google-1');
    const [{ handle }] = await users.find();
    for (const token of [undefined, 'unknown-token']) {
      const res = await call('PUT', '/me/handle', {
        token,
        body: { handle: 'moonlight' },
      });
      expect(res.statusCode).toBe(401);
    }
    expect((await users.find())[0].handle).toBe(handle);
  });

  it('하루가 바뀌는 시각과 시간대를 저장하면 내 정보에 담고, 다시 보내면 바꾼다', async () => {
    const token = await signedUp('google-1');
    const res = await call('PUT', '/me/day-settings', {
      token,
      body: { dayStartHour: 0, timeZone: 'Asia/Seoul', extra: 'ignored' },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers['cache-control']).toBe('no-store');
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      dayStartHour: 0,
      timeZone: 'Asia/Seoul',
    });

    // 설정에서 시각을 바꾸거나 기기 시간대가 바뀌었을 때. 시간대 이름은 대소문자를 맞춰 저장한다
    await call('PUT', '/me/day-settings', {
      token,
      body: { dayStartHour: 4, timeZone: 'america/new_york' },
    });
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      dayStartHour: 4,
      timeZone: 'America/New_York',
    });
  });

  it('틀린 하루 시각이나 모르는 시간대는 400이고 저장하지 않는다', async () => {
    const token = await signedUp('google-1');
    for (const body of [
      undefined,
      {},
      { dayStartHour: 7, timeZone: 'Asia/Seoul' },
      { dayStartHour: -1, timeZone: 'Asia/Seoul' },
      { dayStartHour: 1.5, timeZone: 'Asia/Seoul' },
      { dayStartHour: '4', timeZone: 'Asia/Seoul' },
      { dayStartHour: 4 },
      { dayStartHour: 4, timeZone: 'Mars/Olympus_Mons' },
      { dayStartHour: 4, timeZone: '' },
    ]) {
      const res = await call('PUT', '/me/day-settings', { token, body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-body' });
    }
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      dayStartHour: null,
      timeZone: null,
    });
  });

  it('토큰이 없거나 모르는 토큰이면 하루 시각을 저장하지 않는다', async () => {
    await signedUp('google-1');
    for (const token of [undefined, 'unknown-token']) {
      const res = await call('PUT', '/me/day-settings', {
        token,
        body: { dayStartHour: 4, timeZone: 'Asia/Seoul' },
      });
      expect(res.statusCode).toBe(401);
    }
    const [user] = await users.find();
    expect(user.dayStartHour).toBeNull();
  });

  it('회원이 다시 로그인하면 새 세션을 주고 마지막 로그인을 고친다', async () => {
    const first = await signedUp('google-1');
    const [user] = await users.find();
    await users.update(
      { id: user.id },
      { lastLoginAt: new Date('2026-11-01T00:00:00Z') },
    );

    const res = await login('google-1');
    expect(res.statusCode).toBe(200);
    const { status, token } = res.json<AuthBody>();
    expect(status).toBe('signed-in');
    expect(token).not.toBe(first);
    const [after] = await users.find();
    expect(after.lastLoginAt.getTime()).toBeGreaterThan(
      new Date('2026-11-01T00:00:00Z').getTime(),
    );
    // 앞의 세션도 그대로 쓸 수 있다(기기마다 세션 하나)
    expect(await sessions.count()).toBe(2);
    expect((await call('GET', '/me', { token: first })).statusCode).toBe(200);
  });

  it('이미 회원인 구글 계정으로 다시 가입하면 회원을 더 만들지 않고 로그인한다', async () => {
    await signedUp('google-1');
    const res = await signup('google-1');
    expect(res.statusCode).toBe(200);
    expect(res.json<AuthBody>().status).toBe('signed-in');
    expect(await users.count()).toBe(1);
  });

  it('같은 계정의 가입이 동시에 와도 회원은 하나다', async () => {
    const results = await Promise.all([
      signup('google-1'),
      signup('google-1'),
      signup('google-1'),
    ]);
    expect(results.map((res) => res.statusCode)).toEqual([200, 200, 200]);
    expect(await users.count()).toBe(1);
    expect(await sessions.count()).toBe(3);
  });

  it('구글이 이 서버 앞으로 발급하지 않았거나 틀린 토큰은 거절하고 아무것도 저장하지 않는다', async () => {
    const other = new GoogleTokenSigner();
    const now = Math.floor(Date.now() / 1000);
    const cases: [string, string][] = [
      // 다른 앱(클라이언트) 앞으로 발급한 토큰
      [
        'aud',
        google.idToken('google-1', {
          aud: '300-other.apps.googleusercontent.com',
        }),
      ],
      ['iss', google.idToken('google-1', { iss: 'https://evil.example' })],
      // 시계 오차 5분을 넘겨 끝난 토큰
      ['exp', google.idToken('google-1', { iat: now - 7200, exp: now - 3600 })],
      ['서명', other.idToken('google-1')],
      ['sub 없음', google.idToken('google-1', { sub: undefined })],
      ['모양', 'not-a-jwt'],
    ];
    for (const [name, idToken] of cases) {
      for (const url of ['/auth/google', '/auth/google/signup']) {
        const res = await call('POST', url, {
          body: { idToken, ageConfirmed: true },
        });
        expect(res.statusCode, `${name} ${url}`).toBe(401);
        expect(res.json()).toEqual({ error: 'invalid-token' });
      }
    }
    expect(await users.count()).toBe(0);
  });

  it('본문이 틀리면 400이다', async () => {
    for (const body of [undefined, {}, { idToken: '' }, { idToken: 1 }]) {
      const res = await call('POST', '/auth/google', { body });
      expect(res.statusCode).toBe(400);
    }
  });

  it('토큰이 없거나 모르는 토큰이면 내 정보와 삭제가 401이다', async () => {
    await signedUp('google-1');
    for (const token of [undefined, 'unknown-token', '']) {
      for (const method of ['GET', 'DELETE'] as const) {
        const res = await call(method, '/me', { token });
        expect(res.statusCode, `${method} ${token}`).toBe(401);
        expect(res.json()).toEqual({ error: 'unauthenticated' });
      }
    }
    expect(await users.count()).toBe(1);
  });

  it('인증 방식 이름은 대소문자를 가리지 않는다', async () => {
    const token = await signedUp('google-1');
    const res = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `bearer ${token}` },
      remoteAddress: client,
    });
    expect(res.statusCode).toBe(200);
  });

  it('만든 지 30일이 된 세션은 쓸 수 없고 지운다', async () => {
    const token = await signedUp('google-1');
    const tokenHash = hashToken(token);
    await sessions.update(
      { tokenHash },
      { createdAt: new Date(Date.now() - USER_SESSION_MS + 60_000) },
    );
    expect((await call('GET', '/me', { token })).statusCode).toBe(200);

    await sessions.update(
      { tokenHash },
      { createdAt: new Date(Date.now() - USER_SESSION_MS) },
    );
    const res = await call('GET', '/me', { token });
    expect(res.statusCode).toBe(401);
    expect(await sessions.findOneBy({ tokenHash })).toBeNull();
  });

  it('로그인할 때 끝난 세션을 지운다', async () => {
    const old = await signedUp('google-1');
    await sessions.update(
      { tokenHash: hashToken(old) },
      { createdAt: new Date(Date.now() - USER_SESSION_MS - 1000) },
    );
    await login('google-1');
    expect(await sessions.findOneBy({ tokenHash: hashToken(old) })).toBeNull();
    expect(await sessions.count()).toBe(1);
  });

  it('로그아웃하면 그 세션만 끝나고, 토큰이 없어도 204다', async () => {
    const phone = await signedUp('google-1');
    const tablet = (await login('google-1')).json<AuthBody>().token!;

    const res = await call('POST', '/auth/logout', { token: phone });
    expect(res.statusCode).toBe(204);
    expect((await call('GET', '/me', { token: phone })).statusCode).toBe(401);
    expect((await call('GET', '/me', { token: tablet })).statusCode).toBe(200);

    expect((await call('POST', '/auth/logout')).statusCode).toBe(204);
    expect(
      (await call('POST', '/auth/logout', { token: phone })).statusCode,
    ).toBe(204);
  });

  it('계정을 지우면 회원·구글 계정·모든 세션·모습·펫 이름·이용 규칙 동의가 지워지고 다른 회원은 그대로다', async () => {
    const phone = await signedUp('google-1');
    const tablet = (await login('google-1')).json<AuthBody>().token!;
    const other = await signedUp('google-2');
    for (const token of [phone, other]) {
      await call('PUT', '/me/avatar', { token, body: DEFAULT_AVATARS.m });
      await call('PUT', '/me/pet-names/cat', { token, body: { name: '나비' } });
      await call('PUT', '/me/rules-agreement', {
        token,
        body: { version: RULES_VERSION },
      });
    }

    const res = await call('DELETE', '/me', { token: phone });
    expect(res.statusCode).toBe(204);
    for (const token of [phone, tablet]) {
      expect((await call('GET', '/me', { token })).statusCode).toBe(401);
    }
    expect(await identities.findOneBy({ subject: 'google-1' })).toBeNull();
    expect(await users.count()).toBe(1);
    expect(await sessions.count()).toBe(1);
    expect(await avatars.count()).toBe(1);
    expect(await petNames.count()).toBe(1);
    expect(await agreements.count()).toBe(1);
    expect((await call('GET', '/me', { token: other })).statusCode).toBe(200);

    // 지운 뒤 같은 구글 계정으로 오면 새로 가입해야 한다
    expect((await login('google-1')).json()).toEqual({
      status: 'signup-required',
    });
  });
});
