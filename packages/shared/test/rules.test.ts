// 신고 사유가 이용 규칙의 금지 행동과 하나씩 이어지는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_REASON_LABELS, REPORT_REASONS, RULES } from '../src/rules.ts';

test('신고 사유는 금지 행동과 개수가 같다', () => {
  const [forbidden] = RULES.sections;
  assert.equal(REPORT_REASONS.length, forbidden.items.length);
});

test('신고 사유마다 이름이 있고 겹치지 않는다', () => {
  const labels = REPORT_REASONS.map((reason) => REPORT_REASON_LABELS[reason]);
  assert.ok(labels.every((label) => label.length > 0));
  assert.equal(new Set(labels).size, labels.length);
});
