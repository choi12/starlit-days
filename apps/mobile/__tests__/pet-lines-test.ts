// 펫의 말 목록이 비거나 겹치지 않고, 고르는 함수가 바로 앞에 고른 것을 다시 고르지 않는지 확인하는 테스트
import {
  ALL_DONE_LINES,
  CHECK_LINES,
  DOZE_LINES,
  TAP_LINES,
  pickOne,
} from '../src/pet/lines';

test('말 목록은 둘 이상이고, 빈 말이나 같은 말이 없다', () => {
  for (const lines of [TAP_LINES, DOZE_LINES, CHECK_LINES, ALL_DONE_LINES]) {
    expect(lines.length).toBeGreaterThan(1);
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) expect(line.trim()).toBe(line);
    for (const line of lines) expect(line.length).toBeGreaterThan(0);
  }
});

test('바로 앞에 고른 것은 다시 고르지 않고, 나머지는 모두 고를 수 있다', () => {
  const choices = ['가', '나', '다'];
  const picked = Array.from({ length: 100 }, (_, n) =>
    pickOne(choices, '나', () => n / 100),
  );
  expect(new Set(picked)).toEqual(new Set(['가', '다']));
  expect(pickOne(choices, null, () => 0.5)).toBe('나');
  // 하나뿐이면 그것을 고른다
  expect(pickOne(['가'], '가', () => 0)).toBe('가');
});
