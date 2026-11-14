// 실제 MySQL로 관리자 명단(가린 목록, 주소로 찾기, 소식 수신 끊기, 삭제)과 접속기록 점검, 그 기록 내용을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AdminAccessLog } from '../src/access-logs/admin-access-log.entity.js';
import { Admin } from '../src/admin-auth/admin.entity.js';
import { AdminSessionsService } from '../src/admin-auth/admin-sessions.service.js';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { Signup } from '../src/signups/signup.entity.js';

const SESSION = '__Host-admin_session';

describe('관리자 명단과 접속기록', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let signups: Repository<Signup>;
  let logs: Repository<AdminAccessLog>;
  let adminId = 0;
  let session = '';
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';

  function call(
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    {
      body,
      cookies = { [SESSION]: session },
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

  async function addSignup(
    email: string,
    createdAt: string,
    fields: Partial<Signup> = {},
  ): Promise<number> {
    const { identifiers } = await signups.insert({
      email,
      newsletterOptIn: false,
      utmSource: null,
      consentVersion: '2026-11-14',
      createdAt: new Date(createdAt),
      ...fields,
    });
    return identifiers[0].id as number;
  }

  async function accessLogs() {
    return logs.find({ order: { id: 'ASC' } });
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
    signups = db.getRepository(Signup);
    logs = db.getRepository(AdminAccessLog);
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
    await signups.clear();
    await logs.clear();
    await db.createQueryBuilder().delete().from(Admin).execute();
    const { identifiers } = await db.getRepository(Admin).insert({
      name: '운영자',
      webauthnUserId: 'a'.repeat(86),
      createdAt: new Date(),
    });
    adminId = identifiers[0].id as number;
    session = await app.get(AdminSessionsService).create(adminId);
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 모두 401이고 아무것도 남기지 않는다', async () => {
    const id = await addSignup('minji@example.com', '2026-11-01T00:00:00Z');
    for (const [method, url, body] of [
      ['GET', '/admin/signups'],
      ['POST', '/admin/signups/search', { email: 'minji@example.com' }],
      ['POST', `/admin/signups/${id}/unsubscribe`],
      ['DELETE', `/admin/signups/${id}`],
      ['GET', '/admin/access-logs'],
    ] as const) {
      const res = await call(method, url, { body, cookies: {} });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.headers['cache-control']).toBe('no-store');
    }
    expect(await signups.count()).toBe(1);
    expect(await accessLogs()).toEqual([]);
  });

  describe('목록', () => {
    it('최근 신청부터 주소를 가려 보여 주고, 보낸 신청 번호를 남긴다', async () => {
      const older = await addSignup(
        'minji@example.com',
        '2026-11-01T00:00:00Z',
        { utmSource: 'instagram', newsletterOptIn: true },
      );
      const newer = await addSignup('a@example.com', '2026-11-02T00:00:00Z');

      const res = await call('GET', '/admin/signups');
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.json()).toEqual({
        rows: [
          {
            id: newer,
            maskedEmail: '•••@example.com',
            createdAt: '2026-11-02T00:00:00.000Z',
            utmSource: null,
            consentVersion: '2026-11-14',
            newsletterOptIn: false,
          },
          {
            id: older,
            maskedEmail: 'mi•••@example.com',
            createdAt: '2026-11-01T00:00:00.000Z',
            utmSource: 'instagram',
            consentVersion: '2026-11-14',
            newsletterOptIn: true,
          },
        ],
        total: 2,
        page: 1,
        pageSize: 50,
      });
      expect(res.body).not.toContain('minji');

      const [log] = await accessLogs();
      expect(log).toMatchObject({
        adminId,
        adminName: '운영자',
        ip: client,
        action: 'signups.list',
        detail: '1쪽',
        signupIds: [newer, older],
      });
      expect(log.createdAt).toBeInstanceOf(Date);
    });

    it('50건씩 나누고, 쪽 번호가 틀리면 400이다', async () => {
      await signups.insert(
        Array.from({ length: 51 }, (_, i) => ({
          email: `demo-${i}@example.com`,
          newsletterOptIn: false,
          consentVersion: '2026-11-14',
          createdAt: new Date('2026-11-01T00:00:00Z'),
        })),
      );

      const second = await call('GET', '/admin/signups?page=2');
      expect(second.json()).toMatchObject({ total: 51, page: 2 });
      expect(second.json<{ rows: unknown[] }>().rows).toHaveLength(1);
      for (const page of ['0', 'x']) {
        const res = await call('GET', `/admin/signups?page=${page}`);
        expect(res.statusCode).toBe(400);
        expect(res.json()).toEqual({ error: 'invalid-page' });
      }
      expect((await accessLogs()).map(({ detail }) => detail)).toEqual(['2쪽']);
    });
  });

  describe('주소로 찾기', () => {
    it('신청할 때와 같이 공백·대소문자를 맞춰 찾고 저장한 값을 모두 준다. 입력한 주소는 기록에 없다', async () => {
      const id = await addSignup('minji@example.com', '2026-11-01T00:00:00Z', {
        goal: 'study',
        newsletterOptIn: true,
        newsletterConsentAt: new Date('2026-11-01T00:00:00Z'),
        utmSource: 'instagram',
        utmMedium: 'social',
        utmCampaign: 'launch',
        utmContent: 'reel-1',
      });

      const res = await call('POST', '/admin/signups/search', {
        body: { email: ' MinJi@Example.com ' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        signup: {
          id,
          email: 'minji@example.com',
          goal: 'study',
          newsletterOptIn: true,
          newsletterConsentAt: '2026-11-01T00:00:00.000Z',
          utmSource: 'instagram',
          utmMedium: 'social',
          utmCampaign: 'launch',
          utmContent: 'reel-1',
          consentVersion: '2026-11-14',
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      });

      const missing = await call('POST', '/admin/signups/search', {
        body: { email: 'nobody@example.com' },
      });
      expect(missing.json()).toEqual({ signup: null });

      const found = await accessLogs();
      expect(
        found.map(({ action, detail, signupIds }) => [
          action,
          detail,
          signupIds,
        ]),
      ).toEqual([
        ['signups.search', null, [id]],
        ['signups.search', '없음', []],
      ]);
      expect(JSON.stringify(found)).not.toMatch(/minji|nobody/i);
    });

    it('주소가 없거나 너무 길면 400이고, 다른 출처에서는 403이다', async () => {
      for (const body of [{}, { email: '' }, { email: 'a'.repeat(255) }]) {
        const res = await call('POST', '/admin/signups/search', { body });
        expect(res.statusCode).toBe(400);
        expect(res.json()).toEqual({ error: 'invalid-body' });
      }
      const crossSite = await call('POST', '/admin/signups/search', {
        body: { email: 'minji@example.com' },
        headers: { 'sec-fetch-site': 'same-site' },
      });
      expect(crossSite.statusCode).toBe(403);
      expect(await accessLogs()).toEqual([]);
    });
  });

  describe('소식 수신 끊기', () => {
    it('소식 동의와 동의 시각을 지우고 바뀐 값을 준다', async () => {
      const id = await addSignup('minji@example.com', '2026-11-01T00:00:00Z', {
        newsletterOptIn: true,
        newsletterConsentAt: new Date('2026-11-01T00:00:00Z'),
      });

      const res = await call('POST', `/admin/signups/${id}/unsubscribe`);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        signup: { id, newsletterOptIn: false, newsletterConsentAt: null },
      });
      expect(await signups.findOneBy({ id })).toMatchObject({
        newsletterOptIn: false,
        newsletterConsentAt: null,
      });
      expect(await accessLogs()).toMatchObject([
        { action: 'signups.unsubscribe', signupIds: [id], ip: client },
      ]);
    });

    it('없는 번호는 404, 번호 모양이 틀리면 400이고 남기지 않는다', async () => {
      const missing = await call('POST', '/admin/signups/999/unsubscribe');
      expect(missing.statusCode).toBe(404);
      expect(missing.json()).toEqual({ error: 'not-found' });
      const invalid = await call('POST', '/admin/signups/abc/unsubscribe');
      expect(invalid.statusCode).toBe(400);
      expect(invalid.json()).toEqual({ error: 'invalid-id' });
      expect(await accessLogs()).toEqual([]);
    });
  });

  describe('삭제', () => {
    it('신청을 지우고 지운 번호를 남긴다. 다시 지우면 404다', async () => {
      const id = await addSignup('minji@example.com', '2026-11-01T00:00:00Z');
      const other = await addSignup(
        'other@example.com',
        '2026-11-01T00:00:00Z',
      );

      const res = await call('DELETE', `/admin/signups/${id}`);
      expect(res.statusCode).toBe(204);
      expect(await signups.find()).toMatchObject([{ id: other }]);
      expect(await accessLogs()).toMatchObject([
        { action: 'signups.delete', signupIds: [id] },
      ]);

      const again = await call('DELETE', `/admin/signups/${id}`);
      expect(again.statusCode).toBe(404);
      expect(await logs.count()).toBe(1);
    });

    it('다른 출처의 삭제 요청은 받지 않는다', async () => {
      const id = await addSignup('minji@example.com', '2026-11-01T00:00:00Z');
      const res = await call('DELETE', `/admin/signups/${id}`, {
        headers: { 'sec-fetch-site': 'cross-site' },
      });
      expect(res.statusCode).toBe(403);
      expect(await signups.count()).toBe(1);
    });
  });

  describe('접속기록 점검', () => {
    it('기간 안의 기록을 최근 것부터 주고, 본 일도 남긴다', async () => {
      await logs.insert([
        {
          createdAt: new Date('2026-10-31T14:59:59.999Z'),
          adminId,
          adminName: '운영자',
          ip: '198.51.100.1',
          action: 'login',
          detail: null,
          signupIds: [],
          userIds: [],
        },
        {
          createdAt: new Date('2026-10-31T15:00:00Z'),
          adminId,
          adminName: '운영자',
          ip: '198.51.100.1',
          action: 'signups.delete',
          detail: null,
          signupIds: [7],
          userIds: [],
        },
      ]);

      const res = await call('GET', '/admin/access-logs?from=2026-11-01');
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        rows: [
          {
            createdAt: '2026-10-31T15:00:00.000Z',
            adminName: '운영자',
            ip: '198.51.100.1',
            action: 'signups.delete',
            detail: null,
            signupIds: [7],
          },
        ],
        total: 1,
        page: 1,
        pageSize: 50,
      });

      const all = await call('GET', '/admin/access-logs');
      expect(
        all.json<{ rows: { action: string }[] }>().rows.map((r) => r.action),
      ).toEqual(['access-logs.view', 'signups.delete', 'login']);
      expect(
        (await accessLogs())
          .slice(2)
          .map(({ action, detail }) => [action, detail]),
      ).toEqual([
        ['access-logs.view', '2026-11-01 ~ 지금, 1쪽'],
        ['access-logs.view', '전체 기간, 1쪽'],
      ]);
    });

    it('기간이 틀리면 400이다', async () => {
      const res = await call(
        'GET',
        '/admin/access-logs?from=2026-11-15&to=2026-11-14',
      );
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-range' });
    });
  });
});
