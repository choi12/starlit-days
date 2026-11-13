// 사전 신청 처리 함수를 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_VERSION } from '@starlit-days/shared';
import { onRequestPost } from '../functions/api/signup.js';

const base = {
  email: 'Hello@Example.com ',
  ageConfirmed: true,
  privacyConsent: true,
};

function fakeDb() {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind: (...args) => ({
          run: async () => {
            calls.push({ sql, args });
            return { success: true, meta: { changes: 1 } };
          },
        }),
      };
    },
  };
}

function post(body, contentType = 'application/json') {
  return new Request('https://example.com/api/signup', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('정상 신청은 저장하고 ok를 돌려준다', async () => {
  const DB = fakeDb();
  const res = await onRequestPost({
    request: post({
      ...base,
      goal: 'mind',
      newsletter: true,
      utm: { utm_content: 'char-a' },
    }),
    env: { DB },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(DB.calls.length, 1);
  assert.match(DB.calls[0].sql, /ON CONFLICT\(email\) DO NOTHING/);
  const [
    email,
    goal,
    newsletter,
    newsletterAt,
    ,
    ,
    ,
    utmContent,
    version,
    createdAt,
  ] = DB.calls[0].args;
  assert.equal(email, 'hello@example.com');
  assert.equal(goal, 'mind');
  assert.equal(newsletter, 1);
  assert.equal(newsletterAt, createdAt);
  assert.equal(utmContent, 'char-a');
  assert.equal(version, CONSENT_VERSION);
});

test('개발 소식에 동의하지 않으면 동의 시각을 남기지 않는다', async () => {
  const DB = fakeDb();
  await onRequestPost({ request: post(base), env: { DB } });
  assert.equal(DB.calls[0].args[2], 0);
  assert.equal(DB.calls[0].args[3], null);
});

test('봇은 저장하지 않고 성공처럼 답한다', async () => {
  const DB = fakeDb();
  const res = await onRequestPost({
    request: post({ ...base, website: 'x' }),
    env: { DB },
  });
  assert.equal(res.status, 200);
  assert.equal(DB.calls.length, 0);
});

test('검증 실패는 400과 오류 이름을 돌려준다', async () => {
  const DB = fakeDb();
  const res = await onRequestPost({
    request: post({ ...base, privacyConsent: false }),
    env: { DB },
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { ok: false, error: 'privacy' });
  assert.equal(DB.calls.length, 0);
});

test('예약 도메인이 아닌 주소는 저장하지 않고 demo 오류를 돌려준다', async () => {
  const DB = fakeDb();
  const res = await onRequestPost({
    request: post({ ...base, email: 'someone@gmail.com' }),
    env: { DB },
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { ok: false, error: 'demo' });
  assert.equal(DB.calls.length, 0);
});

test('JSON이 아니면 400', async () => {
  const DB = fakeDb();
  assert.equal(
    (
      await onRequestPost({
        request: post('email=a', 'application/x-www-form-urlencoded'),
        env: { DB },
      })
    ).status,
    400,
  );
  assert.equal(
    (await onRequestPost({ request: post('{broken'), env: { DB } })).status,
    400,
  );
});

test('DB 오류는 500으로 돌려준다', async () => {
  const DB = {
    prepare: () => ({
      bind: () => ({
        run: async () => {
          throw new Error('D1 down');
        },
      }),
    }),
  };
  const res = await onRequestPost({ request: post(base), env: { DB } });
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { ok: false, error: 'server' });
});
