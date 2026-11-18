// 실제 MySQL과 테스트용 서명 키로 정지한 회원이 내 정보·계정 삭제·로그아웃만 쓸 수 있는지, 정지 중 탈퇴와 관리자가 지운 계정의
// 다시 가입 막기, 탈퇴 뒤 신고·정지 기록을 1년 두는 것, 로그인할 때 기한이 지난 기록을 지우는 것을 확인한다
import { ConfigService } from '@nestjs/config';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { createHash } from 'node:crypto';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { Report } from '../src/reports/report.entity.js';
import { GoogleIdTokenVerifier } from '../src/users/google-id-token.verifier.js';
import { SignupBlock } from '../src/users/signup-block.entity.js';
import { User } from '../src/users/user.entity.js';
import { UserIdentity } from '../src/users/user-identity.entity.js';
import { UserSuspension } from '../src/users/user-suspension.entity.js';
import { GoogleTokenSigner, verifierFor } from './support/google-id-tokens.js';

const DAY_MS = 24 * 60 * 60_000;

type AuthBody = { status: string; token?: string; until?: string };

const hashOf = (sub: string) =>
  createHash('sha256').update(`google:${sub}`).digest('hex');

describe('정지와 다시 가입 막기', () => {
  const google = new GoogleTokenSigner();
  let app: NestNodeApplication;
  let db: DataSource;
  let users: Repository<User>;
  let suspensions: Repository<UserSuspension>;
  let reports: Repository<Report>;
  let blocks: Repository<SignupBlock>;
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

  function login(sub: string) {
    return call('POST', '/auth/google', {
      body: { idToken: google.idToken(sub) },
    });
  }

  function signup(sub: string) {
    return call('POST', '/auth/google/signup', {
      body: { idToken: google.idToken(sub), ageConfirmed: true },
    });
  }

  // 가입하고 세션 토큰과 회원 번호를 돌려준다
  async function member(sub: string): Promise<{ token: string; id: number }> {
    const res = await signup(sub);
    expect(res.statusCode).toBe(200);
    const identity = await db
      .getRepository(UserIdentity)
      .findOneByOrFail({ provider: 'google', subject: sub });
    return { token: res.json<AuthBody>().token!, id: identity.userId };
  }

  // 정지 기록을 바로 넣는다. 기본은 어제 시작한 7일 정지(지금 정지 중)다
  async function suspend(
    userId: number | null,
    fields: Partial<UserSuspension> = {},
  ): Promise<UserSuspension> {
    const startsAt = new Date(Date.now() - DAY_MS);
    const { identifiers } = await suspensions.insert({
      userId,
      reason: 'harassment',
      startsAt,
      endsAt: new Date(startsAt.getTime() + 7 * DAY_MS),
      createdBy: '운영자',
      ...fields,
    });
    return suspensions.findOneByOrFail({ id: identifiers[0].id as number });
  }

  // 신고를 바로 넣고 번호를 돌려준다
  async function filed(
    reporterId: number | null,
    reportedId: number | null,
    purgeAfter: Date | null = null,
  ): Promise<number> {
    const { identifiers } = await reports.insert({
      reporterId,
      reportedId,
      source: 'room',
      reason: 'abuse',
      nickname: '별빛',
      createdAt: new Date(),
      purgeAfter,
    });
    return identifiers[0].id as number;
  }

  const yearAfter = (date: Date) => {
    const end = new Date(date);
    end.setUTCFullYear(end.getUTCFullYear() + 1);
    return end.getTime();
  };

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
    suspensions = db.getRepository(UserSuspension);
    reports = db.getRepository(Report);
    blocks = db.getRepository(SignupBlock);
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
    // 신고·정지 기록·다시 가입 막기는 회원이 지워져도 남으므로 따로 비운다
    await reports.clear();
    await suspensions.clear();
    await blocks.clear();
    await db.createQueryBuilder().delete().from(User).execute();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('정지 중이면 내 정보와 계정 삭제 말고는 403 suspended이고, 내 정보에 끝나는 때와 사유를 준다', async () => {
    const { token, id } = await member('google-1');
    const other = await member('google-2');
    const { endsAt } = await suspend(id);

    const me = await call('GET', '/me', { token });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      id,
      suspension: { endsAt: endsAt.toISOString(), reason: 'harassment' },
    });

    for (const [method, url, body] of [
      ['PUT', '/me/avatar', DEFAULT_AVATARS.f],
      ['GET', '/me/blocks', undefined],
      ['GET', '/me/room', undefined],
      ['GET', '/me/neighbors', undefined],
      ['GET', '/me/guestbook', undefined],
    ] as const) {
      const res = await call(method, url, { token, body });
      expect(res.statusCode, url).toBe(403);
      expect(res.json()).toEqual({ error: 'suspended' });
    }
    // 정지하지 않은 회원은 그대로다
    expect(
      (await call('GET', '/me/blocks', { token: other.token })).statusCode,
    ).toBe(200);
    expect(
      (await call('GET', '/me', { token: other.token })).json(),
    ).toMatchObject({ suspension: null });

    // 정지 중에도 로그인하면 세션을 주고, 로그아웃할 수 있다
    const again = await login('google-1');
    expect(again.json()).toMatchObject({ status: 'signed-in' });
    const fresh = again.json<AuthBody>().token!;
    expect((await call('GET', '/me', { token: fresh })).statusCode).toBe(200);
    expect(
      (await call('POST', '/auth/logout', { token: fresh })).statusCode,
    ).toBe(204);
    expect((await call('GET', '/me', { token: fresh })).statusCode).toBe(401);
  });

  it('풀었거나 끝난 정지는 막지 않는다', async () => {
    const { token, id } = await member('google-1');
    const row = await suspend(id, {
      liftedAt: new Date(),
      liftedBy: '운영자',
    });
    expect((await call('GET', '/me/blocks', { token })).statusCode).toBe(200);
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      suspension: null,
    });

    await suspensions.update(
      { id: row.id },
      { liftedAt: null, liftedBy: null, endsAt: new Date(Date.now() - 1000) },
    );
    expect((await call('GET', '/me/blocks', { token })).statusCode).toBe(200);
    expect((await call('GET', '/me', { token })).json()).toMatchObject({
      suspension: null,
    });

    // 같은 세션도 정지가 생기면 바로 막힌다
    await suspend(id);
    expect((await call('GET', '/me/blocks', { token })).statusCode).toBe(403);
  });

  it('정지 중에 탈퇴하면 정지가 끝날 때까지 같은 구글 계정의 다시 가입을 막고, 끝나면 가입할 수 있다', async () => {
    const { token, id } = await member('google-1');
    await member('google-2');
    const { endsAt } = await suspend(id);

    expect((await call('DELETE', '/me', { token })).statusCode).toBe(204);
    expect(await users.countBy({ id })).toBe(0);
    const [block] = await blocks.find();
    expect(block).toMatchObject({
      subjectHash: hashOf('google-1'),
      blockedUntil: endsAt,
      cause: 'suspended',
    });
    expect(await blocks.count()).toBe(1);

    const blocked = await login('google-1');
    expect(blocked.statusCode).toBe(200);
    expect(blocked.json()).toEqual({
      status: 'signup-blocked',
      until: endsAt.toISOString(),
    });
    const refused = await signup('google-1');
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual({
      error: 'signup-blocked',
      until: endsAt.toISOString(),
    });
    expect(await users.count()).toBe(1);

    // 막는 끝이 지나면 다시 가입한다
    await blocks.update({ id: block.id }, { blockedUntil: new Date() });
    expect((await login('google-1')).json()).toEqual({
      status: 'signup-required',
    });
    expect((await signup('google-1')).statusCode).toBe(200);
    expect(await users.count()).toBe(2);
  });

  it('정지 중이 아니면 탈퇴해도 다시 가입을 막지 않는다', async () => {
    const { token, id } = await member('google-1');
    await suspend(id, { endsAt: new Date(Date.now() - 1000) });
    expect((await call('DELETE', '/me', { token })).statusCode).toBe(204);
    expect(await blocks.count()).toBe(0);
    expect((await login('google-1')).json()).toEqual({
      status: 'signup-required',
    });
  });

  it('관리자가 지운 계정은 막는 동안 로그인·가입이 막히고, 다른 구글 계정은 그대로다', async () => {
    const until = new Date(Date.now() + 300 * DAY_MS);
    await blocks.insert({
      subjectHash: hashOf('google-1'),
      blockedUntil: until,
      cause: 'deleted',
      createdAt: new Date(),
    });
    expect((await login('google-1')).json()).toEqual({
      status: 'signup-blocked',
      until: until.toISOString(),
    });
    expect((await signup('google-1')).statusCode).toBe(403);
    expect((await login('google-2')).json()).toEqual({
      status: 'signup-required',
    });
    expect((await signup('google-2')).statusCode).toBe(200);
  });

  it('신고당한 회원이 탈퇴하면 그 신고와 정지 기록을 1년 뒤 지우게 하고, 신고한 사람만 탈퇴한 신고는 그대로 둔다', async () => {
    const a = await member('google-1');
    const b = await member('google-2');
    const aboutB = await filed(a.id, b.id);
    const byB = await filed(b.id, a.id);
    const suspension = await suspend(b.id, {
      endsAt: new Date(Date.now() - 1000),
    });
    const before = new Date();

    expect((await call('DELETE', '/me', { token: b.token })).statusCode).toBe(
      204,
    );
    const after = new Date();
    const removed = await reports.findOneByOrFail({ id: aboutB });
    expect(removed).toMatchObject({ reporterId: a.id, reportedId: null });
    const kept = await reports.findOneByOrFail({ id: byB });
    expect(kept).toMatchObject({
      reporterId: null,
      reportedId: a.id,
      purgeAfter: null,
    });
    const record = await suspensions.findOneByOrFail({ id: suspension.id });
    expect(record.userId).toBeNull();
    for (const at of [removed.purgeAfter!, record.purgeAfter!]) {
      expect(at.getTime()).toBeGreaterThanOrEqual(yearAfter(before));
      expect(at.getTime()).toBeLessThanOrEqual(yearAfter(after));
    }
  });

  it('로그인할 때 기한이 지난 신고·정지 기록·다시 가입 막기를 지우고 나머지는 둔다', async () => {
    const { id } = await member('google-1');
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + DAY_MS);
    const keptReports = [
      await filed(null, id),
      await filed(null, null, future),
    ];
    await filed(null, null, past);
    const keptSuspension = await suspend(id, {
      endsAt: past,
      purgeAfter: future,
    });
    await suspend(null, {
      endsAt: past,
      purgeAfter: past,
    });
    await blocks.insert([
      {
        subjectHash: hashOf('gone-1'),
        blockedUntil: past,
        cause: 'deleted',
        createdAt: past,
      },
      {
        subjectHash: hashOf('gone-2'),
        blockedUntil: future,
        cause: 'suspended',
        createdAt: past,
      },
    ]);

    expect((await login('google-1')).json()).toMatchObject({
      status: 'signed-in',
    });
    expect(
      (await reports.find({ order: { id: 'ASC' } })).map((row) => row.id),
    ).toEqual(keptReports);
    expect((await suspensions.find()).map((row) => row.id)).toEqual([
      keptSuspension.id,
    ]);
    expect((await blocks.find()).map((row) => row.subjectHash)).toEqual([
      hashOf('gone-2'),
    ]);
  });
});
