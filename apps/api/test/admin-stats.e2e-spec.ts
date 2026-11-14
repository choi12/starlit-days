// 실제 MySQL에 방문·신청을 넣고 관리자 채널 지표의 로그인 검사, 기간 경계, 채널 묶기를 확인한다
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
import { Visit } from '../src/visits/visit.entity.js';

// vitest.config.e2e.ts가 정한 값
const SITE_ORIGIN = 'https://site.example';
const SESSION = '__Host-admin_session';

describe('GET /admin/stats', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let visits: Repository<Visit>;
  let signups: Repository<Signup>;
  let session = '';
  let nextSignup = 1;
  // 요청 제한이 테스트끼리 섞이지 않게 요청마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;

  function getStats(
    query = '',
    cookies: Record<string, string> = { [SESSION]: session },
  ) {
    return app.inject({
      method: 'GET',
      url: `/admin/stats${query}`,
      cookies,
      remoteAddress: `203.0.113.${nextClient++}`,
    });
  }

  async function addVisit(utmSource: string | null, createdAt: string) {
    await visits.insert({ utmSource, createdAt: new Date(createdAt) });
  }

  async function addSignup(utmSource: string | null, createdAt: string) {
    await signups.insert({
      email: `demo-${nextSignup++}@example.com`,
      newsletterOptIn: false,
      utmSource,
      consentVersion: 'test',
      createdAt: new Date(createdAt),
    });
  }

  function channelsOf(res: Awaited<ReturnType<typeof getStats>>) {
    const { channels } = res.json<{
      channels: { channel: string; sessions: number; signups: number }[];
    }>();
    return Object.fromEntries(
      channels.map(({ channel, ...counts }) => [channel, counts]),
    );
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
    visits = db.getRepository(Visit);
    signups = db.getRepository(Signup);
  });

  beforeEach(async () => {
    await visits.clear();
    await signups.clear();
    await db.getRepository(AdminAccessLog).clear();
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

  it('지표를 본 일을 기간과 함께 접속기록에 남긴다. 틀린 기간은 남기지 않는다', async () => {
    await getStats();
    await getStats('?from=2026-11-01&to=2026-11-14');
    await getStats('?from=nope');

    const logs = await db
      .getRepository(AdminAccessLog)
      .find({ order: { id: 'ASC' } });
    expect(logs.map(({ action, detail }) => [action, detail])).toEqual([
      ['stats.view', '전체 기간'],
      ['stats.view', '2026-11-01 ~ 2026-11-14'],
    ]);
    expect(logs[0]).toMatchObject({ adminName: '운영자', signupIds: [] });
  });

  it('로그인하지 않으면 401이고, 기간이 틀려도 로그인 검사가 먼저다', async () => {
    for (const query of ['', '?from=nope']) {
      const res = await getStats(query, {});
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
      expect(res.headers['cache-control']).toBe('no-store');
    }
  });

  it('전체 기간의 채널별 세션·신청과 기타의 원래 값, 사이트 출처를 준다', async () => {
    await addVisit('instagram', '2026-11-01T00:00:00Z');
    await addVisit('Instagram', '2026-11-02T00:00:00Z');
    await addVisit(null, '2026-11-02T00:00:00Z');
    await addVisit('ig', '2026-11-03T00:00:00Z');
    await addSignup('instagram', '2026-11-02T00:00:00Z');
    await addSignup(null, '2026-11-03T00:00:00Z');
    await addSignup('ig', '2026-11-03T00:00:00Z');

    const res = await getStats();
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.json<Record<string, unknown>>();
    expect(body.siteOrigin).toBe(SITE_ORIGIN);
    expect(body.otherSources).toEqual([
      { source: 'ig', sessions: 1, signups: 1 },
    ]);
    expect(body.otherSourceCount).toBe(1);
    expect(channelsOf(res)).toEqual({
      instagram: { sessions: 2, signups: 1 },
      tiktok: { sessions: 0, signups: 0 },
      youtube: { sessions: 0, signups: 0 },
      x: { sessions: 0, signups: 0 },
      threads: { sessions: 0, signups: 0 },
      direct: { sessions: 1, signups: 1 },
      other: { sessions: 1, signups: 1 },
    });
  });

  it('기간은 한국 시간 시작 날짜 0시부터 끝 날짜 24시 전까지다', async () => {
    // 한국 시간 2026-11-01 0시는 UTC 2026-10-31 15시다
    await addVisit('tiktok', '2026-10-31T14:59:59.999Z');
    await addVisit('tiktok', '2026-10-31T15:00:00.000Z');
    await addVisit('tiktok', '2026-11-14T14:59:59.999Z');
    await addVisit('tiktok', '2026-11-14T15:00:00.000Z');
    await addSignup('tiktok', '2026-10-31T14:59:59.999Z');
    await addSignup('tiktok', '2026-11-14T14:59:59.999Z');

    const res = await getStats('?from=2026-11-01&to=2026-11-14');
    expect(res.statusCode).toBe(200);
    expect(channelsOf(res).tiktok).toEqual({ sessions: 2, signups: 1 });

    const onlyFrom = await getStats('?from=2026-11-01');
    expect(channelsOf(onlyFrom).tiktok).toEqual({ sessions: 3, signups: 1 });

    const onlyTo = await getStats('?to=2026-10-31');
    expect(channelsOf(onlyTo).tiktok).toEqual({ sessions: 1, signups: 1 });
  });

  it('기간이 틀리면 400 invalid-range다', async () => {
    for (const query of [
      '?from=2026-11-15&to=2026-11-14',
      '?from=2026-13-01',
      '?from=',
      '?to=2026-11-01&to=2026-11-02',
    ]) {
      const res = await getStats(query);
      expect(res.statusCode, query).toBe(400);
      expect(res.json()).toEqual({ error: 'invalid-range' });
    }
  });
});
