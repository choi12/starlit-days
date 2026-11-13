// 실제 MySQL에 붙여 사전 신청 저장, 거절, CORS, 요청 제한을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { CONSENT_VERSION } from '@starlit-days/shared';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { Signup } from '../src/signups/signup.entity.js';

// vitest.config.e2e.ts가 정한 값
const SITE_ORIGIN = 'https://site.example';

const valid = {
  email: 'demo-a1b2c3@example.com',
  goal: 'study',
  ageConfirmed: true,
  privacyConsent: true,
  newsletter: true,
  website: '',
  utm: { utm_source: 'instagram', utm_medium: 'social' },
};

describe('POST /signups', () => {
  let app: NestNodeApplication;
  let signups: Repository<Signup>;
  // 요청 제한이 테스트끼리 섞이지 않게 요청마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  const newClient = () => `203.0.113.${nextClient++}`;

  function post(payload: unknown, remoteAddress = newClient()) {
    return app.inject({
      method: 'POST',
      url: '/signups',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify(payload),
      remoteAddress,
    });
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
    signups = app.get(DataSource).getRepository(Signup);
  });

  beforeEach(async () => {
    await signups.clear();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('검증한 신청을 동의문 판과 함께 저장하고 200과 ok를 돌려준다', async () => {
    const before = Date.now();
    const res = await post({ ...valid, email: ' Demo-A1B2C3@Example.com ' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    const rows = await signups.find();
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row).toMatchObject({
      email: 'demo-a1b2c3@example.com',
      goal: 'study',
      newsletterOptIn: true,
      utmSource: 'instagram',
      utmMedium: 'social',
      utmCampaign: null,
      utmContent: null,
      consentVersion: CONSENT_VERSION,
    });
    expect(row.createdAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(row.newsletterConsentAt).toEqual(row.createdAt);
  });

  it('소식 받기에 동의하지 않으면 동의 시각을 비우고, 목록에 없는 목표는 비운다', async () => {
    await post({ ...valid, newsletter: false, goal: 'sleep' });

    const [row] = await signups.find();
    expect(row).toMatchObject({
      goal: null,
      newsletterOptIn: false,
      newsletterConsentAt: null,
    });
  });

  it('이미 신청한 주소면 처음 신청을 그대로 두고 똑같이 성공으로 답한다', async () => {
    await post(valid);
    const res = await post({ ...valid, goal: 'mind', newsletter: false });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    const rows = await signups.find();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ goal: 'study', newsletterOptIn: true });
  });

  it('악센트만 다른 주소는 다른 신청으로 저장한다', async () => {
    await post({ ...valid, email: 'jose@example.com' });
    await post({ ...valid, email: 'josé@example.com' });

    expect(await signups.count()).toBe(2);
  });

  it.each([
    ['email', { email: 'not-an-email' }],
    ['age', { ageConfirmed: false }],
    ['privacy', { privacyConsent: false }],
  ])(
    '검증에 걸리면 400과 사이트가 읽는 오류(%s)를 돌려주고 저장하지 않는다',
    async (error, change) => {
      const res = await post({ ...valid, ...change });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ ok: false, error });
      expect(await signups.count()).toBe(0);
    },
  );

  it('JSON이 아닌 본문은 저장하지 않고 400으로 답한다', async () => {
    for (const headers of [
      { 'content-type': 'application/json' },
      { 'content-type': 'text/plain' },
    ]) {
      const res = await app.inject({
        method: 'POST',
        url: '/signups',
        headers,
        payload: '{"email":',
        remoteAddress: newClient(),
      });
      expect(res.statusCode).toBe(400);
    }
    expect(await signups.count()).toBe(0);
  });

  it('시연 모드에서는 예약 도메인이 아닌 주소를 demo 오류로 거절한다', async () => {
    const res = await post({ ...valid, email: 'someone@gmail.com' });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ ok: false, error: 'demo' });
    expect(await signups.count()).toBe(0);
  });

  it('숨은 칸을 채운 봇에게는 저장하지 않고 성공처럼 답한다', async () => {
    const res = await post({ ...valid, website: 'https://spam.example' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    expect(await signups.count()).toBe(0);
  });

  it('사이트 출처의 사전 요청(preflight)에 POST와 Content-Type을 허락한다', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/signups',
      headers: {
        origin: SITE_ORIGIN,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(SITE_ORIGIN);
    expect(res.headers['access-control-allow-methods']).toBe('POST');
    expect(res.headers['access-control-allow-headers']).toBe('Content-Type');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('다른 출처에도 사이트 출처만 알려 주어 브라우저가 응답을 막게 한다', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/signups',
      headers: {
        origin: 'https://evil.example',
        'content-type': 'application/json',
      },
      payload: JSON.stringify(valid),
      remoteAddress: newClient(),
    });

    expect(res.headers['access-control-allow-origin']).toBe(SITE_ORIGIN);
  });

  describe('요청 제한', () => {
    it('같은 주소에서 1분에 10번을 넘으면 429로 답하고, 다른 주소는 그대로 받는다', async () => {
      const client = newClient();
      for (let i = 0; i < 10; i++) {
        const res = await post(
          { ...valid, email: `demo-${i}@example.com` },
          client,
        );
        expect(res.statusCode).toBe(200);
      }

      const blocked = await post(
        { ...valid, email: 'demo-10@example.com' },
        client,
      );
      expect(blocked.statusCode).toBe(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      expect(await signups.count()).toBe(10);

      expect((await post(valid)).statusCode).toBe(200);
    });

    it('사설 주소의 프록시(Caddy)가 넘긴 요청은 X-Forwarded-For의 클라이언트 IP로 센다', async () => {
      const proxy = '172.18.0.3';
      const send = (client: string) =>
        app.inject({
          method: 'POST',
          url: '/signups',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': client,
          },
          payload: JSON.stringify(valid),
          remoteAddress: proxy,
        });

      const client = newClient();
      for (let i = 0; i < 10; i++) {
        expect((await send(client)).statusCode).toBe(200);
      }
      expect((await send(client)).statusCode).toBe(429);
      // 같은 프록시를 거쳐도 클라이언트가 다르면 따로 센다
      expect((await send(newClient())).statusCode).toBe(200);
    });

    it('프록시가 아닌 곳에서 보낸 X-Forwarded-For로는 제한을 피하지 못한다', async () => {
      const client = newClient();
      const send = (forwardedFor: string) =>
        app.inject({
          method: 'POST',
          url: '/signups',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': forwardedFor,
          },
          payload: JSON.stringify(valid),
          remoteAddress: client,
        });

      for (let i = 0; i < 10; i++) {
        expect((await send(newClient())).statusCode).toBe(200);
      }
      expect((await send(newClient())).statusCode).toBe(429);
    });
  });
});
