// 실제 MySQL로 관리자 회원 목록(최근 가입순, 닉네임·동의한 이용 규칙 판·정지, 구글 계정 번호 빼기)·상세와
// 정지·정지 풀기·계정 삭제(다시 가입 막기 1년, 신고·정지 기록 1년), 그 접속기록을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { RULES_VERSION } from '@starlit-days/shared';
import { createHash } from 'node:crypto';
import { DataSource, IsNull, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AdminAccessLog } from '../src/access-logs/admin-access-log.entity.js';
import { Admin } from '../src/admin-auth/admin.entity.js';
import { AdminSessionsService } from '../src/admin-auth/admin-sessions.service.js';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { DemoVillage } from '../src/demo/demo-village.entity.js';
import { Report } from '../src/reports/report.entity.js';
import { SignupBlock } from '../src/users/signup-block.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';
import { UserIdentity } from '../src/users/user-identity.entity.js';
import { UserRuleAgreement } from '../src/users/user-rule-agreement.entity.js';
import { UserSuspension } from '../src/users/user-suspension.entity.js';

const DAY_MS = 24 * 60 * 60_000;

const SESSION = '__Host-admin_session';

describe('관리자 회원 목록', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let logs: Repository<AdminAccessLog>;
  let suspensions: Repository<UserSuspension>;
  let reports: Repository<Report>;
  let blocks: Repository<SignupBlock>;
  let session = '';
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';

  function list(
    url: string,
    cookies: Record<string, string> = { [SESSION]: session },
  ) {
    return app.inject({
      method: 'GET',
      url,
      headers: { 'sec-fetch-site': 'same-origin' },
      cookies,
      remoteAddress: client,
    });
  }

  function call(
    method: 'GET' | 'POST',
    url: string,
    {
      body,
      cookies = { [SESSION]: session },
      site = 'same-origin',
    }: { body?: unknown; cookies?: Record<string, string>; site?: string } = {},
  ) {
    return app.inject({
      method,
      url,
      headers: {
        'sec-fetch-site': site,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      cookies,
      payload: body === undefined ? undefined : JSON.stringify(body),
      remoteAddress: client,
    });
  }

  // 정지 기록을 바로 넣는다. 기본은 지금 정지 중인 7일 정지다
  async function suspended(
    userId: number,
    fields: Partial<UserSuspension> = {},
  ) {
    const startsAt = new Date(Date.now() - DAY_MS);
    const { identifiers } = await suspensions.insert({
      userId,
      reason: 'abuse',
      startsAt,
      endsAt: new Date(startsAt.getTime() + 7 * DAY_MS),
      createdBy: '운영자',
      ...fields,
    });
    return identifiers[0].id as number;
  }

  // 신고를 바로 넣는다
  async function reported(reportedId: number, closedAt: Date | null = null) {
    await reports.insert({
      reporterId: null,
      reportedId,
      source: 'room',
      reason: 'abuse',
      nickname: '별빛',
      createdAt: new Date(),
      closedAt,
    });
  }

  const lastLog = async () =>
    (await logs.find({ order: { id: 'ASC' } })).at(-1);

  async function addUser(createdAt: string, lastLoginAt: string, sub: string) {
    const { identifiers } = await db.getRepository(User).insert({
      createdAt: new Date(createdAt),
      ageConfirmedAt: new Date(createdAt),
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: new Date(lastLoginAt),
    });
    const id = identifiers[0].id as number;
    await db.getRepository(UserIdentity).insert({
      provider: 'google',
      subject: sub,
      userId: id,
      createdAt: new Date(createdAt),
    });
    return id;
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
    logs = db.getRepository(AdminAccessLog);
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
    await db.createQueryBuilder().delete().from(DemoVillage).execute();
    await db.createQueryBuilder().delete().from(User).execute();
    await logs.clear();
    await db.createQueryBuilder().delete().from(Admin).execute();
    const { identifiers } = await db.getRepository(Admin).insert({
      name: '운영자',
      webauthnUserId: 'a'.repeat(86),
      createdAt: new Date(),
    });
    session = await app
      .get(AdminSessionsService)
      .create(identifiers[0].id as number);
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 401이고 아무것도 남기지 않는다', async () => {
    await addUser('2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z', 'google-1');
    const res = await list('/admin/users', {});
    expect(res.statusCode).toBe(401);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(await logs.count()).toBe(0);
  });

  it('최근 가입부터 닉네임·가장 늦게 동의한 이용 규칙 판과 함께 보여 주고 전체 회원 수를 주며, 구글 계정 번호는 담지 않는다', async () => {
    const older = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-10T00:00:00Z',
      'google-1',
    );
    const newer = await addUser(
      '2026-11-02T00:00:00Z',
      '2026-11-02T00:00:00Z',
      'google-2',
    );
    await db.getRepository(User).update({ id: older }, { nickname: '별빛' });
    await db.getRepository(UserRuleAgreement).insert([
      {
        userId: older,
        version: RULES_VERSION,
        agreedAt: new Date('2026-11-10T00:00:00Z'),
      },
      {
        userId: older,
        version: '2026-01-01',
        agreedAt: new Date('2026-11-01T00:00:00Z'),
      },
    ]);

    const res = await list('/admin/users');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      rows: [
        {
          id: newer,
          nickname: null,
          createdAt: '2026-11-02T00:00:00.000Z',
          lastLoginAt: '2026-11-02T00:00:00.000Z',
          providers: ['google'],
          rulesVersion: null,
          suspendedUntil: null,
        },
        {
          id: older,
          nickname: '별빛',
          createdAt: '2026-11-01T00:00:00.000Z',
          lastLoginAt: '2026-11-10T00:00:00.000Z',
          providers: ['google'],
          rulesVersion: RULES_VERSION,
          suspendedUntil: null,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 50,
    });
    expect(res.body).not.toContain('google-1');

    expect(await logs.find()).toEqual([
      expect.objectContaining({
        adminName: '운영자',
        ip: client,
        action: 'users.list',
        detail: '1쪽',
        signupIds: [],
        userIds: [newer, older],
      }),
    ]);
  });

  it('웹 체험판의 체험 마을 회원(방문자·시연 이웃)은 목록과 회원 수에서 뺀다', async () => {
    const real = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    const { identifiers } = await db
      .getRepository(DemoVillage)
      .insert({ createdAt: new Date() });
    await db.getRepository(User).insert({
      createdAt: new Date('2026-11-02T00:00:00Z'),
      ageConfirmedAt: new Date('2026-11-02T00:00:00Z'),
      lastLoginAt: new Date('2026-11-02T00:00:00Z'),
      roomKey: newRoomKey(),
      handle: newHandle(),
      nickname: '시연',
      villageId: identifiers[0].id as number,
    });

    const res = await list('/admin/users');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      rows: [expect.objectContaining({ id: real })],
      total: 1,
    });
  });

  it('50명씩 나누고, 넘친 쪽은 빈 목록과 전체 수를 준다', async () => {
    for (let i = 0; i < 51; i += 1) {
      await addUser('2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z', `g-${i}`);
    }
    const second = await list('/admin/users?page=2');
    expect(second.json()).toMatchObject({ total: 51, page: 2 });
    expect(second.json<{ rows: unknown[] }>().rows).toHaveLength(1);

    const beyond = await list('/admin/users?page=3');
    expect(beyond.json()).toMatchObject({ rows: [], total: 51 });
    expect((await logs.find({ order: { id: 'ASC' } })).at(-1)).toMatchObject({
      detail: '3쪽',
      userIds: [],
    });

    expect((await list('/admin/users?page=0')).statusCode).toBe(400);
  });

  it('목록에 정지 중인 회원의 정지가 끝나는 때를 주고, 풀었거나 끝난 정지는 주지 않는다', async () => {
    const now = '2026-11-01T00:00:00Z';
    const active = await addUser(now, now, 'google-1');
    const lifted = await addUser(now, now, 'google-2');
    const ended = await addUser(now, now, 'google-3');
    const endsAt = new Date(Date.now() + 3 * DAY_MS);
    await suspended(active, { endsAt });
    await suspended(lifted, { liftedAt: new Date(), liftedBy: '운영자' });
    await suspended(ended, { endsAt: new Date(Date.now() - 1000) });

    const { rows } = (await list('/admin/users')).json<{
      rows: { id: number; suspendedUntil: string | null }[];
    }>();
    expect(
      Object.fromEntries(rows.map((row) => [row.id, row.suspendedUntil])),
    ).toEqual({
      [active]: endsAt.toISOString(),
      [lifted]: null,
      [ended]: null,
    });
  });

  it('로그인하지 않으면 401, 다른 출처면 403이고 아무것도 바꾸거나 남기지 않는다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    for (const [method, url, body] of [
      ['GET', `/admin/users/${id}`, undefined],
      ['POST', `/admin/users/${id}/suspensions`, { days: 7, reason: 'abuse' }],
      ['POST', `/admin/users/${id}/suspensions/lift`, undefined],
      ['POST', `/admin/users/${id}/delete`, { reason: 'abuse' }],
    ] as const) {
      expect((await call(method, url, { body, cookies: {} })).statusCode).toBe(
        401,
      );
      if (method === 'POST')
        expect(
          (await call(method, url, { body, site: 'cross-site' })).statusCode,
        ).toBe(403);
    }
    expect(await logs.count()).toBe(0);
    expect(await suspensions.count()).toBe(0);
    expect(await db.getRepository(User).countBy({ id })).toBe(1);
  });

  it('상세는 회원 정보·늦게 정지한 순의 정지 기록·받은 신고 수를 주고 접속기록을 남긴다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-10T00:00:00Z',
      'google-1',
    );
    await db
      .getRepository(User)
      .update({ id }, { nickname: null, nicknameRemoved: true });
    const older = await suspended(id, {
      reason: 'spam',
      startsAt: new Date('2026-11-02T00:00:00Z'),
      endsAt: new Date('2026-11-09T00:00:00Z'),
    });
    const newer = await suspended(id, {
      startsAt: new Date('2026-11-10T00:00:00Z'),
      endsAt: new Date('2026-11-11T00:00:00Z'),
      liftedAt: new Date('2026-11-10T12:00:00Z'),
      liftedBy: '도우미',
    });
    await reported(id);
    await reported(id, new Date());
    const other = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-2',
    );
    await reported(other);

    const res = await call('GET', `/admin/users/${id}`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      user: {
        id,
        nickname: null,
        nicknameRemoved: true,
        createdAt: '2026-11-01T00:00:00.000Z',
        lastLoginAt: '2026-11-10T00:00:00.000Z',
        providers: ['google'],
        rulesVersion: null,
        suspendedUntil: null,
        suspensions: [
          {
            id: newer,
            reason: 'abuse',
            startsAt: '2026-11-10T00:00:00.000Z',
            endsAt: '2026-11-11T00:00:00.000Z',
            createdBy: '운영자',
            liftedAt: '2026-11-10T12:00:00.000Z',
            liftedBy: '도우미',
          },
          {
            id: older,
            reason: 'spam',
            startsAt: '2026-11-02T00:00:00.000Z',
            endsAt: '2026-11-09T00:00:00.000Z',
            createdBy: '운영자',
            liftedAt: null,
            liftedBy: null,
          },
        ],
        reports: { total: 2, open: 1 },
      },
    });
    expect(res.body).not.toContain('google-1');
    expect(await lastLog()).toMatchObject({
      action: 'users.view',
      detail: `${id}번 회원`,
      userIds: [id],
    });

    expect((await call('GET', '/admin/users/0')).statusCode).toBe(400);
    const missing = await call('GET', `/admin/users/${other + 100}`);
    expect(missing.statusCode).toBe(404);
    expect(await logs.count()).toBe(1);
  });

  it('7일·30일 정지하고, 정지 중이면 409 already-suspended다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    const before = Date.now();
    const res = await call('POST', `/admin/users/${id}/suspensions`, {
      body: { days: 30, reason: 'harassment' },
    });
    expect(res.statusCode).toBe(204);
    const [row] = await suspensions.find();
    expect(row).toMatchObject({
      userId: id,
      reason: 'harassment',
      createdBy: '운영자',
      liftedAt: null,
      purgeAfter: null,
    });
    expect(row.startsAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(row.endsAt.getTime() - row.startsAt.getTime()).toBe(30 * DAY_MS);
    expect(await lastLog()).toMatchObject({
      action: 'users.suspend',
      detail: `${id}번 회원 30일 정지(괴롭힘·위협)`,
      userIds: [id],
    });

    const again = await call('POST', `/admin/users/${id}/suspensions`, {
      body: { days: 7, reason: 'abuse' },
    });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'already-suspended' });
    expect(await suspensions.count()).toBe(1);
    expect(await logs.count()).toBe(1);

    // 끝난 정지는 막지 않는다
    await suspensions.update(
      { id: row.id },
      { endsAt: new Date(Date.now() - 1000) },
    );
    expect(
      (
        await call('POST', `/admin/users/${id}/suspensions`, {
          body: { days: 7, reason: 'abuse' },
        })
      ).statusCode,
    ).toBe(204);
    const latest = await suspensions.findOneOrFail({
      where: { userId: id },
      order: { id: 'DESC' },
    });
    expect(latest.endsAt.getTime() - latest.startsAt.getTime()).toBe(
      7 * DAY_MS,
    );
  });

  it('정지 본문이 틀리거나 없는 회원이면 정지하지 않는다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    for (const body of [
      {},
      { days: 14, reason: 'abuse' },
      { days: '7', reason: 'abuse' },
      { days: 7, reason: 'other' },
      { days: 7 },
      { days: 7, reason: 'abuse', extra: true },
    ]) {
      const res = await call('POST', `/admin/users/${id}/suspensions`, {
        body,
      });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
    const missing = await call('POST', `/admin/users/${id + 1}/suspensions`, {
      body: { days: 7, reason: 'abuse' },
    });
    expect(missing.statusCode).toBe(404);
    expect(await suspensions.count()).toBe(0);
    expect(await logs.count()).toBe(0);
  });

  it('정지를 일찍 풀고, 정지 중이 아니면 409 not-suspended다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    const ended = await suspended(id, { endsAt: new Date(Date.now() - 1000) });
    const active = await suspended(id);
    const before = Date.now();

    const res = await call('POST', `/admin/users/${id}/suspensions/lift`);
    expect(res.statusCode).toBe(204);
    const row = await suspensions.findOneByOrFail({ id: active });
    expect(row.liftedBy).toBe('운영자');
    expect(row.liftedAt!.getTime()).toBeGreaterThanOrEqual(before);
    expect(
      (await suspensions.findOneByOrFail({ id: ended })).liftedAt,
    ).toBeNull();
    expect(await lastLog()).toMatchObject({
      action: 'users.unsuspend',
      detail: `${id}번 회원 정지 풀기`,
      userIds: [id],
    });

    const again = await call('POST', `/admin/users/${id}/suspensions/lift`);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'not-suspended' });
    expect(await logs.count()).toBe(1);
  });

  it('계정을 지우면 1년 동안 그 구글 계정의 다시 가입을 막고, 신고당한 기록과 정지 기록은 1년 뒤 지우게 한다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    const other = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-2',
    );
    await suspended(id);
    await reported(id);
    await reported(other);
    const before = new Date();

    const res = await call('POST', `/admin/users/${id}/delete`, {
      body: { reason: 'illegal' },
    });
    expect(res.statusCode).toBe(204);
    const after = new Date();
    expect(await db.getRepository(User).countBy({ id })).toBe(0);
    expect(await db.getRepository(UserIdentity).countBy({ userId: id })).toBe(
      0,
    );

    const yearAfter = (date: Date) => {
      const end = new Date(date);
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      return end.getTime();
    };
    const [block] = await blocks.find();
    expect(block).toMatchObject({
      subjectHash: createHash('sha256').update('google:google-1').digest('hex'),
      cause: 'deleted',
    });
    expect(await blocks.count()).toBe(1);
    for (const at of [
      block.blockedUntil,
      ...(await reports.findBy({ reportedId: IsNull() })).map(
        (row) => row.purgeAfter!,
      ),
      ...(await suspensions.find()).map((row) => row.purgeAfter!),
    ]) {
      expect(at.getTime()).toBeGreaterThanOrEqual(yearAfter(before));
      expect(at.getTime()).toBeLessThanOrEqual(yearAfter(after));
    }
    expect(await suspensions.findOneByOrFail({})).toMatchObject({
      userId: null,
    });
    expect(await reports.findOneByOrFail({ reportedId: other })).toMatchObject({
      purgeAfter: null,
    });
    expect(await lastLog()).toMatchObject({
      action: 'users.delete',
      detail: `${id}번 회원 계정 삭제(불법)`,
      userIds: [id],
    });

    const again = await call('POST', `/admin/users/${id}/delete`, {
      body: { reason: 'illegal' },
    });
    expect(again.statusCode).toBe(404);
    expect(await blocks.count()).toBe(1);
  });

  it('삭제 사유가 틀리면 지우지 않는다', async () => {
    const id = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-01T00:00:00Z',
      'google-1',
    );
    for (const body of [undefined, {}, { reason: 'other' }]) {
      const res = await call('POST', `/admin/users/${id}/delete`, { body });
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect(await db.getRepository(User).countBy({ id })).toBe(1);
    expect(await blocks.count()).toBe(0);
    expect(await logs.count()).toBe(0);
  });
});
