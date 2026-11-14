// 실제 MySQL과 소프트웨어 인증기로 관리자 패스키 등록·로그인·세션 시간 제한·로그아웃·위조 요청 방어와 그 접속기록을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import {
  DataSource,
  type EntityTarget,
  type ObjectLiteral,
  type QueryDeepPartialEntity,
} from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AdminAccessLog } from '../src/access-logs/admin-access-log.entity.js';
import { Admin } from '../src/admin-auth/admin.entity.js';
import { AdminEnrollment } from '../src/admin-auth/admin-enrollment.entity.js';
import { AdminLoginChallenge } from '../src/admin-auth/admin-login-challenge.entity.js';
import { AdminPasskey } from '../src/admin-auth/admin-passkey.entity.js';
import { AdminSession } from '../src/admin-auth/admin-session.entity.js';
import { createEnrollment } from '../src/admin-auth/enrollments.js';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { VirtualAuthenticator } from './support/virtual-authenticator.js';

// vitest.config.e2e.ts가 정한 값
const ADMIN_ORIGIN = 'https://admin.example';
const RP_ID = 'admin.example';
const SESSION = '__Host-admin_session';
const LOGIN = '__Host-admin_login';

describe('관리자 패스키 로그인', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';

  function call(
    method: 'GET' | 'POST',
    url: string,
    {
      body,
      cookies = {},
      headers = { 'sec-fetch-site': 'same-origin' },
    }: {
      body?: unknown;
      cookies?: Record<string, string>;
      headers?: Record<string, string>;
    } = {},
  ) {
    return app.inject({
      method,
      url,
      headers: {
        ...headers,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      cookies,
      payload: body === undefined ? undefined : JSON.stringify(body),
      remoteAddress: client,
    });
  }

  function cookieFrom(res: Awaited<ReturnType<typeof call>>, name: string) {
    return res.cookies.find((cookie) => cookie.name === name);
  }

  // 등록 링크를 만들고 인증기로 패스키를 등록한다
  async function enroll(
    authenticator: VirtualAuthenticator,
    { name = '운영자', replace = false } = {},
  ) {
    const token = await createEnrollment(db, name, replace);
    const options = await call('POST', '/admin/enrollment/options', {
      body: { token },
    });
    return call('POST', '/admin/enrollment', {
      body: { token, response: authenticator.register(options.json()) },
    });
  }

  // 로그인 옵션을 받아 인증기로 서명하고 로그인한다
  async function login(
    authenticator: VirtualAuthenticator,
    cookies: Record<string, string> = {},
  ) {
    const options = await call('POST', '/admin/login/options');
    const challengeCookie = cookieFrom(options, LOGIN)!.value;
    return call('POST', '/admin/login', {
      body: { response: authenticator.authenticate(options.json()) },
      cookies: { ...cookies, [LOGIN]: challengeCookie },
    });
  }

  // 시간이 지난 것처럼 한 표의 모든 행을 고친다(Repository.update는 빈 조건을 받지 않는다)
  async function updateAll<T extends ObjectLiteral>(
    entity: EntityTarget<T>,
    fields: QueryDeepPartialEntity<T>,
  ) {
    await db.createQueryBuilder().update(entity).set(fields).execute();
  }

  async function loggedIn(
    authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN),
  ) {
    await enroll(authenticator);
    const res = await login(authenticator);
    return cookieFrom(res, SESSION)!.value;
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
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
    // 관리자를 지우면 패스키·세션·등록 링크가 외래 키로 같이 지워진다
    await db.getRepository(AdminLoginChallenge).clear();
    await db.createQueryBuilder().delete().from(Admin).execute();
    await db.getRepository(AdminAccessLog).clear();
  });

  // 남은 접속기록을 남긴 차례대로
  async function accessLogs() {
    return db.getRepository(AdminAccessLog).find({ order: { id: 'ASC' } });
  }

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('등록 링크로 패스키를 등록하고, 그 패스키로 로그인해 내 정보를 받고, 로그아웃한다', async () => {
    const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
    const token = await createEnrollment(db, '운영자', false);

    const options = await call('POST', '/admin/enrollment/options', {
      body: { token },
    });
    expect(options.statusCode).toBe(200);
    expect(options.json()).toMatchObject({
      rp: { id: RP_ID },
      user: { name: '운영자' },
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });
    const enrolled = await call('POST', '/admin/enrollment', {
      body: { token, response: authenticator.register(options.json()) },
    });
    expect(enrolled.statusCode).toBe(204);
    expect(await db.getRepository(AdminEnrollment).count()).toBe(0);
    const [passkey] = await db.getRepository(AdminPasskey).find();
    expect(passkey).toMatchObject({
      id: authenticator.id,
      counter: 0,
      transports: ['internal'],
      lastUsedAt: null,
    });

    const loginOptions = await call('POST', '/admin/login/options');
    expect(loginOptions.statusCode).toBe(200);
    expect(loginOptions.json()).toMatchObject({
      rpId: RP_ID,
      userVerification: 'required',
    });
    expect(loginOptions.json()).not.toHaveProperty('allowCredentials.0');
    expect(cookieFrom(loginOptions, LOGIN)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/',
      maxAge: 600,
    });

    const loggedInRes = await call('POST', '/admin/login', {
      body: { response: authenticator.authenticate(loginOptions.json()) },
      cookies: { [LOGIN]: cookieFrom(loginOptions, LOGIN)!.value },
    });
    expect(loggedInRes.statusCode).toBe(204);
    const session = cookieFrom(loggedInRes, SESSION)!;
    // 만료 시각이 없어 브라우저를 닫으면 지워진다
    expect(session).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/',
    });
    expect(session.maxAge).toBeUndefined();
    expect(session.expires).toBeUndefined();
    // 챌린지 쿠키는 지운다
    expect(cookieFrom(loggedInRes, LOGIN)?.value).toBe('');
    expect(
      await db.getRepository(AdminPasskey).findOneBy({ id: authenticator.id }),
    ).toMatchObject({
      counter: 1,
      lastUsedAt: expect.any(Date),
    });

    const me = await call('GET', '/admin/me', {
      cookies: { [SESSION]: session.value },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toEqual({ name: '운영자', demo: true });
    expect(me.headers['cache-control']).toBe('no-store');

    const loggedOut = await call('POST', '/admin/logout', {
      cookies: { [SESSION]: session.value },
    });
    expect(loggedOut.statusCode).toBe(204);
    expect(cookieFrom(loggedOut, SESSION)?.value).toBe('');
    expect(await db.getRepository(AdminSession).count()).toBe(0);
    const afterLogout = await call('GET', '/admin/me', {
      cookies: { [SESSION]: session.value },
    });
    expect(afterLogout.statusCode).toBe(401);

    // 내 정보 확인은 업무가 아니라서 남기지 않는다
    const logs = await accessLogs();
    expect(logs.map(({ action }) => action)).toEqual([
      'enroll',
      'login',
      'logout',
    ]);
    for (const log of logs) {
      expect(log).toMatchObject({
        adminId: passkey.adminId,
        adminName: '운영자',
        ip: client,
        detail: null,
        signupIds: [],
      });
    }
  });

  it('세션 토큰은 DB에 해시로만 둔다', async () => {
    const token = await loggedIn();

    const [row] = await db.getRepository(AdminSession).find();
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.tokenHash).not.toContain(token);
  });

  describe('등록 링크', () => {
    it('한 번 쓰면 다시 쓸 수 없다', async () => {
      const token = await createEnrollment(db, '운영자', false);
      const options = await call('POST', '/admin/enrollment/options', {
        body: { token },
      });
      const response = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN).register(
        options.json(),
      );
      await call('POST', '/admin/enrollment', { body: { token, response } });

      const again = await call('POST', '/admin/enrollment/options', {
        body: { token },
      });
      expect(again.statusCode).toBe(400);
      expect(again.json()).toEqual({ error: 'invalid-link' });
      const replay = await call('POST', '/admin/enrollment', {
        body: { token, response },
      });
      expect(replay.statusCode).toBe(400);
      expect(await db.getRepository(AdminPasskey).count()).toBe(1);
    });

    it('15분이 지나면 쓸 수 없다', async () => {
      const token = await createEnrollment(db, '운영자', false);
      await updateAll(AdminEnrollment, { expiresAt: new Date(Date.now() - 1) });

      const res = await call('POST', '/admin/enrollment/options', {
        body: { token },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-link' });
    });

    it('사용자 확인(생체 인식·PIN) 없이 만든 패스키는 등록하지 않는다', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      authenticator.userVerified = false;

      const res = await enroll(authenticator);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'enrollment-failed' });
      expect(await db.getRepository(AdminPasskey).count()).toBe(0);
    });

    it('예비 패스키를 더하면 두 패스키 모두 로그인되고, 같은 이름은 같은 관리자다', async () => {
      const first = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      const second = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      await enroll(first);

      const token = await createEnrollment(db, '운영자', false);
      const options = await call('POST', '/admin/enrollment/options', {
        body: { token },
      });
      // 이미 등록한 인증기를 다시 등록하지 않게 옵션에 넣는다
      expect(options.json().excludeCredentials).toEqual([
        { id: first.id, type: 'public-key', transports: ['internal'] },
      ]);
      await call('POST', '/admin/enrollment', {
        body: { token, response: second.register(options.json()) },
      });

      expect(await db.getRepository(Admin).count()).toBe(1);
      expect((await login(first)).statusCode).toBe(204);
      expect((await login(second)).statusCode).toBe(204);
    });

    it('잃은 패스키를 바꾸는 링크(--replace)는 다른 패스키와 세션을 모두 지운다', async () => {
      const lost = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      const oldSession = await loggedIn(lost);
      const replacement = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);

      expect((await enroll(replacement, { replace: true })).statusCode).toBe(
        204,
      );

      const passkeys = await db.getRepository(AdminPasskey).find();
      expect(passkeys.map(({ id }) => id)).toEqual([replacement.id]);
      const me = await call('GET', '/admin/me', {
        cookies: { [SESSION]: oldSession },
      });
      expect(me.statusCode).toBe(401);
      expect((await login(lost)).statusCode).toBe(401);
      expect((await login(replacement)).statusCode).toBe(204);
      const logs = await accessLogs();
      expect(logs.map(({ action, detail }) => [action, detail])).toEqual([
        ['enroll', null],
        ['login', null],
        ['enroll', '다른 패스키와 세션 지움'],
        ['login', null],
      ]);
    });
  });

  describe('로그인', () => {
    it('사용자 확인(생체 인식·PIN) 없는 응답은 거절한다', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      await enroll(authenticator);
      authenticator.userVerified = false;

      const res = await login(authenticator);
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'login-failed' });
      expect(cookieFrom(res, SESSION)).toBeUndefined();
      // 실패한 로그인은 접속이 아니라서 운영 로그에만 남는다
      expect((await accessLogs()).map(({ action }) => action)).toEqual([
        'enroll',
      ]);
    });

    it('다른 출처에서 서명한 응답은 거절한다(피싱 사이트)', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      await enroll(authenticator);

      const options = await call('POST', '/admin/login/options');
      const res = await call('POST', '/admin/login', {
        body: {
          response: authenticator.authenticate(
            options.json(),
            'https://admin.example.evil',
          ),
        },
        cookies: { [LOGIN]: cookieFrom(options, LOGIN)!.value },
      });
      expect(res.statusCode).toBe(401);
    });

    it('챌린지는 그 쿠키를 받은 브라우저가 한 번만 쓸 수 있다', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      await enroll(authenticator);
      const options = await call('POST', '/admin/login/options');
      const challengeCookie = cookieFrom(options, LOGIN)!.value;
      const response = authenticator.authenticate(options.json());

      const withoutCookie = await call('POST', '/admin/login', {
        body: { response },
      });
      expect(withoutCookie.statusCode).toBe(401);
      const first = await call('POST', '/admin/login', {
        body: { response },
        cookies: { [LOGIN]: challengeCookie },
      });
      expect(first.statusCode).toBe(204);
      const replay = await call('POST', '/admin/login', {
        body: { response },
        cookies: { [LOGIN]: challengeCookie },
      });
      expect(replay.statusCode).toBe(401);
    });

    it('10분이 지난 챌린지는 쓸 수 없다', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      await enroll(authenticator);
      const options = await call('POST', '/admin/login/options');
      await updateAll(AdminLoginChallenge, {
        expiresAt: new Date(Date.now() - 1),
      });

      const res = await call('POST', '/admin/login', {
        body: { response: authenticator.authenticate(options.json()) },
        cookies: { [LOGIN]: cookieFrom(options, LOGIN)!.value },
      });
      expect(res.statusCode).toBe(401);
    });

    it('서명 횟수가 저장된 값보다 늘지 않으면 복제된 인증기로 보고 거절한다', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      await enroll(authenticator);
      await login(authenticator);
      authenticator.counter = 0;

      expect((await login(authenticator)).statusCode).toBe(401);
    });

    it('로그인 전 세션 쿠키가 있으면 그 세션을 끝내고 새 토큰을 준다', async () => {
      const authenticator = new VirtualAuthenticator(RP_ID, ADMIN_ORIGIN);
      const before = await loggedIn(authenticator);

      const res = await login(authenticator, { [SESSION]: before });
      const after = cookieFrom(res, SESSION)!.value;
      expect(after).not.toBe(before);
      expect(await db.getRepository(AdminSession).count()).toBe(1);
      const me = await call('GET', '/admin/me', {
        cookies: { [SESSION]: before },
      });
      expect(me.statusCode).toBe(401);
    });

    it('IP 하나가 1분에 10번까지만 로그인 옵션을 받는다', async () => {
      for (let i = 0; i < 10; i++) {
        expect((await call('POST', '/admin/login/options')).statusCode).toBe(
          200,
        );
      }
      expect((await call('POST', '/admin/login/options')).statusCode).toBe(429);
    });
  });

  describe('세션 시간 제한', () => {
    const ageSession = (fields: QueryDeepPartialEntity<AdminSession>) =>
      updateAll(AdminSession, fields);

    it('15분 동안 요청이 없으면 끝나고 세션을 지운다', async () => {
      const token = await loggedIn();
      await ageSession({ lastSeenAt: new Date(Date.now() - 15 * 60_000) });

      const me = await call('GET', '/admin/me', {
        cookies: { [SESSION]: token },
      });
      expect(me.statusCode).toBe(401);
      expect(me.json()).toEqual({ error: 'unauthenticated' });
      expect(await db.getRepository(AdminSession).count()).toBe(0);
    });

    it('요청이 있으면 쉬는 시간을 다시 센다', async () => {
      const token = await loggedIn();
      const twoMinutesAgo = new Date(Date.now() - 2 * 60_000);
      await ageSession({ lastSeenAt: twoMinutesAgo });

      await call('GET', '/admin/me', { cookies: { [SESSION]: token } });
      const [row] = await db.getRepository(AdminSession).find();
      expect(row.lastSeenAt.getTime()).toBeGreaterThan(twoMinutesAgo.getTime());
    });

    it('계속 쓰더라도 로그인한 지 8시간이 지나면 끝난다', async () => {
      const token = await loggedIn();
      await ageSession({ createdAt: new Date(Date.now() - 8 * 60 * 60_000) });

      const me = await call('GET', '/admin/me', {
        cookies: { [SESSION]: token },
      });
      expect(me.statusCode).toBe(401);
    });

    it('세션 쿠키가 없거나 모르는 토큰이면 401이다', async () => {
      expect((await call('GET', '/admin/me')).statusCode).toBe(401);
      const unknown = await call('GET', '/admin/me', {
        cookies: { [SESSION]: 'not-a-session' },
      });
      expect(unknown.statusCode).toBe(401);
      expect(unknown.headers['cache-control']).toBe('no-store');
    });
  });

  describe('위조 요청 방어', () => {
    it.each([
      [
        '같은 사이트의 다른 호스트(소개 사이트)',
        { 'sec-fetch-site': 'same-site' },
      ],
      ['다른 사이트', { 'sec-fetch-site': 'cross-site' }],
      [
        'Sec-Fetch-Site 없이 다른 Origin',
        { origin: 'https://starlitdays.example' },
      ],
      ['출처를 알 수 없는 요청', {}],
    ])('%s에서 온 상태 변경 요청은 403이다', async (_, headers) => {
      const res = await call('POST', '/admin/login/options', { headers });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toEqual({ error: 'cross-origin' });
      expect(cookieFrom(res, LOGIN)).toBeUndefined();
    });

    it('로그아웃도 다른 사이트에서는 받지 않는다', async () => {
      const token = await loggedIn();

      const res = await call('POST', '/admin/logout', {
        headers: { 'sec-fetch-site': 'cross-site' },
        cookies: { [SESSION]: token },
      });
      expect(res.statusCode).toBe(403);
      expect(await db.getRepository(AdminSession).count()).toBe(1);
    });

    it('Sec-Fetch-Site를 보내지 않는 브라우저는 관리자 Origin이면 받는다', async () => {
      const res = await call('POST', '/admin/login/options', {
        headers: { origin: ADMIN_ORIGIN },
      });
      expect(res.statusCode).toBe(200);
    });
  });
});
