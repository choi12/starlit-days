// 사전 신청 입력 검증을 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDemoEmail, parseSignup } from '../src/signup.ts';

const base = {
  email: 'Hello@Example.com ',
  ageConfirmed: true,
  privacyConsent: true,
};

// 통과해야 하는 입력의 정규화된 값을 꺼낸다
function valueOf(input: object) {
  const r = parseSignup(input);
  assert.ok(r.ok);
  return r.value;
}

test('필수 항목만 있으면 통과하고 이메일을 정규화한다', () => {
  const v = valueOf(base);
  assert.equal(v.email, 'hello@example.com');
  assert.equal(v.goal, null);
  assert.equal(v.newsletter, false);
  assert.equal(v.utm_source, null);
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

test('예약 도메인 주소만 시연 주소로 본다', () => {
  for (const email of [
    'a@example.com',
    'a@example.net',
    'a@example.org',
    'a@demo.example',
    'a@Example.COM',
  ]) {
    assert.equal(isDemoEmail(email), true, email);
  }
  for (const email of [
    'a@gmail.com',
    'a@example.co.kr',
    'a@notexample.com',
    'a@example.com.evil.io',
  ]) {
    assert.equal(isDemoEmail(email), false, email);
  }
});

test('신청 검증은 주소의 도메인을 가리지 않는다', () => {
  assert.equal(valueOf({ ...base, email: 'a@gmail.com' }).email, 'a@gmail.com');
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
  assert.equal(valueOf({ ...base, goal: 'study' }).goal, 'study');
  assert.equal(valueOf({ ...base, goal: 'hack' }).goal, null);
});

test('개발 소식 동의는 true일 때만 켠다', () => {
  assert.equal(valueOf({ ...base, newsletter: true }).newsletter, true);
  assert.equal(valueOf({ ...base, newsletter: 'yes' }).newsletter, false);
});

test('UTM은 문자열만 받고 100자로 자른다', () => {
  const v = valueOf({
    ...base,
    utm: { utm_source: ' meta ', utm_content: 'a'.repeat(300), utm_medium: 7 },
  });
  assert.equal(v.utm_source, 'meta');
  assert.equal(v.utm_content?.length, 100);
  assert.equal(v.utm_medium, null);
  assert.equal(v.utm_campaign, null);
});
