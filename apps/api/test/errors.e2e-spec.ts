// 실제 앱에서 Nest가 만드는 오류(없는 주소, 잘못된 JSON, 요청 제한)도 { error } 모양으로 나가는지 확인한다
import type { NestNodeApplication } from '@nestjs/platform-node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { memberRequest, newClient, startTestApp } from './support/app.js';

describe('오류 응답', () => {
  let app: NestNodeApplication;

  beforeAll(async () => {
    app = await startTestApp();
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('없는 주소는 404 not-found다', async () => {
    const res = await memberRequest(app, newClient(), 'GET', '/nowhere');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not-found' });
  });

  it('JSON이 깨진 본문은 400 bad-request다', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/signups',
      headers: { 'content-type': 'application/json' },
      payload: '{"email":',
      remoteAddress: newClient(),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'bad-request' });
  });

  it('요청 제한에 걸리면 429 too-many-requests다', async () => {
    const client = newClient();
    // 사전 신청은 IP 하나가 1분에 10번까지다. 본문이 틀려도 센다
    for (let i = 0; i < 10; i++)
      expect(
        (await memberRequest(app, client, 'POST', '/signups', { body: {} }))
          .statusCode,
      ).toBe(400);
    const res = await memberRequest(app, client, 'POST', '/signups', {
      body: {},
    });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'too-many-requests' });
  });
});
