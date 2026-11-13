// 실제 MySQL에 붙여 방문 저장, 봇 거르기, CORS, 요청 제한을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { Visit } from '../src/visits/visit.entity.js';

// vitest.config.e2e.ts가 정한 값
const SITE_ORIGIN = 'https://site.example';

const BROWSER =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

describe('POST /visits', () => {
  let app: NestNodeApplication;
  let visits: Repository<Visit>;
  // 요청 제한이 테스트끼리 섞이지 않게 요청마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  const newClient = () => `203.0.113.${nextClient++}`;

  // userAgent가 null이면 User-Agent 헤더 없이 보낸다
  function post(
    payload: unknown,
    { userAgent = BROWSER as string | null, remoteAddress = newClient() } = {},
  ) {
    return app.inject({
      method: 'POST',
      url: '/visits',
      headers: {
        'content-type': 'application/json',
        'user-agent': userAgent ?? undefined,
      },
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
    visits = app.get(DataSource).getRepository(Visit);
  });

  beforeEach(async () => {
    await visits.clear();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('브라우저가 보낸 유입 경로 값을 정리해 저장하고 204로 답한다', async () => {
    const before = Date.now();
    const res = await post({
      utm_source: ' instagram ',
      utm_medium: 'social',
      utm_content: 7,
    });

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    const rows = await visits.find();
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row).toMatchObject({
      utmSource: 'instagram',
      utmMedium: 'social',
      utmCampaign: null,
      utmContent: null,
    });
    expect(row.createdAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('유입 경로 값 없이 들어온 방문도 값을 비워 센다', async () => {
    expect((await post({})).statusCode).toBe(204);

    const rows = await visits.find();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      utmContent: null,
    });
  });

  it.each([
    [
      '검색 로봇',
      'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    ],
    [
      '헤드리스 브라우저',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/142.0.0.0 Safari/537.36',
    ],
    ['명령줄 도구', 'curl/8.7.1'],
    ['User-Agent 없음', null],
  ])(
    '세지 않는 요청(%s)에도 똑같이 204로 답하고 저장하지 않는다',
    async (_, userAgent) => {
      const res = await post({ utm_source: 'instagram' }, { userAgent });

      expect(res.statusCode).toBe(204);
      expect(await visits.count()).toBe(0);
    },
  );

  it('사이트 출처의 사전 요청(preflight)에 POST와 Content-Type을 허락한다', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/visits',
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
  });

  it('같은 주소에서 1분에 60번을 넘으면 429로 답하고, 다른 주소는 그대로 받는다', async () => {
    const remoteAddress = newClient();
    for (let i = 0; i < 60; i++) {
      expect((await post({}, { remoteAddress })).statusCode).toBe(204);
    }

    const blocked = await post({}, { remoteAddress });
    expect(blocked.statusCode).toBe(429);
    expect(await visits.count()).toBe(60);

    expect((await post({})).statusCode).toBe(204);
  });
});
