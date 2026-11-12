// 사전 신청 입력 검증과 신청 처리 함수를 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSignup, CONSENT_VERSION } from '../src/signup.js';
import { onRequestPost } from '../functions/api/signup.js';

const base = {
  email: 'Hello@Example.com ',
  ageConfirmed: true,
  privacyConsent: true,
};

test('필수 항목만 있으면 통과하고 이메일을 정규화한다', () => {
  const r = parseSignup(base);
  assert.equal(r.ok, true);
  assert.equal(r.value.email, 'hello@example.com');
  assert.equal(r.value.goal, null);
  assert.equal(r.value.newsletter, false);
  assert.equal(r.value.utm_source, null);
});

test('이메일 형식이 틀리면 email 오류', () => {
  for (const email of [
    '',
    'abc',
    'a@b',
    'a b@c.com',
    'x'.repeat(250) + '@a.com',
    42,
    undefined,
  ]) {
    assert.deepEqual(
      parseSignup({ ...base, email }),
      { ok: false, error: 'email' },
      String(email),
    );
  }
});

test('시연 사이트라 예약 도메인 주소만 받는다', () => {
  for (const email of [
    'a@example.com',
    'a@example.net',
    'a@example.org',
    'a@demo.example',
  ]) {
    assert.equal(parseSignup({ ...base, email }).ok, true, email);
  }
  for (const email of [
    'a@gmail.com',
    'a@example.co.kr',
    'a@notexample.com',
    'a@example.com.evil.io',
  ]) {
    assert.deepEqual(
      parseSignup({ ...base, email }),
      { ok: false, error: 'demo' },
      email,
    );
  }
});

test('만 14세 이상 확인이 true가 아니면 age 오류', () => {
  for (const ageConfirmed of [false, 'true', 1, undefined]) {
    assert.deepEqual(parseSignup({ ...base, ageConfirmed }), {
      ok: false,
      error: 'age',
    });
  }
});

test('개인정보 동의가 true가 아니면 privacy 오류', () => {
  for (const privacyConsent of [false, 'on', undefined]) {
    assert.deepEqual(parseSignup({ ...base, privacyConsent }), {
      ok: false,
      error: 'privacy',
    });
  }
});

test('숨은 칸이 채워지면 봇으로 본다', () => {
  assert.deepEqual(parseSignup({ ...base, website: 'http://spam' }), {
    ok: false,
    bot: true,
  });
});

test('목표는 정해진 값만 받고 나머지는 비운다', () => {
  assert.equal(parseSignup({ ...base, goal: 'study' }).value.goal, 'study');
  assert.equal(parseSignup({ ...base, goal: 'hack' }).value.goal, null);
});

test('개발 소식 동의는 true일 때만 켠다', () => {
  assert.equal(
    parseSignup({ ...base, newsletter: true }).value.newsletter,
    true,
  );
  assert.equal(
    parseSignup({ ...base, newsletter: 'yes' }).value.newsletter,
    false,
  );
});

test('UTM은 문자열만 받고 100자로 자른다', () => {
  const v = parseSignup({
    ...base,
    utm: { utm_source: ' meta ', utm_content: 'a'.repeat(300), utm_medium: 7 },
  }).value;
  assert.equal(v.utm_source, 'meta');
  assert.equal(v.utm_content.length, 100);
  assert.equal(v.utm_medium, null);
  assert.equal(v.utm_campaign, null);
});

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
