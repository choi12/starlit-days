// 유입 경로 값(UTM) 정리를 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUtm } from '../src/utm.ts';

const empty = {
  utm_source: null,
  utm_medium: null,
  utm_campaign: null,
  utm_content: null,
};

test('객체가 아니면 모든 값을 null로 둔다', () => {
  for (const input of [undefined, null, 'utm_source=meta', 42, true]) {
    assert.deepEqual(parseUtm(input), empty, String(input));
  }
});

test('네 값만 꺼내고, 앞뒤 공백을 지우고 100자로 자르며, 글자가 아니거나 빈 값은 null로 둔다', () => {
  assert.deepEqual(
    parseUtm({
      utm_source: ' instagram ',
      utm_medium: 7,
      utm_campaign: '   ',
      utm_content: 'a'.repeat(300),
      utm_term: 'extra',
    }),
    {
      utm_source: 'instagram',
      utm_medium: null,
      utm_campaign: null,
      utm_content: 'a'.repeat(100),
    },
  );
});
