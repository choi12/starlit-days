// 펫의 말 목록이 비거나 겹치지 않고, 고르는 함수가 바로 앞에 고른 것을 다시 고르지 않으며, 펫 이름과 이름을 묻는 말이 맞는지 확인하는 테스트
import { PET_KINDS, type PetKind } from '@starlit-days/pixel-art';

import {
  ALL_DONE_LINES,
  CHECK_LINES,
  DOZE_LINES,
  KEPT_LINES,
  NAMED_LINES,
  TAP_LINES,
  askNameLine,
  petName,
  pickOne,
} from '../src/pet/lines';

test('말 목록은 둘 이상이고, 빈 말이나 같은 말이 없다', () => {
  for (const lines of [
    TAP_LINES,
    DOZE_LINES,
    CHECK_LINES,
    ALL_DONE_LINES,
    NAMED_LINES,
    KEPT_LINES,
  ]) {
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

test('펫 이름은 회원이 지은 이름이고, 짓지 않았거나 「그대로 둘래」면 기본 이름이다', () => {
  expect(petName('cat')).toBe('치즈');
  expect(petName('cat', { cat: '나비', dog: null })).toBe('나비');
  expect(petName('dog', { cat: '나비', dog: null })).toBe('콩이');
});

test('이름을 묻는 말은 기본 이름으로 자기를 소개하고, 기본 이름은 모두 받침 없이 끝나 「야」가 맞다', () => {
  expect(askNameLine('cat')).toBe('나는 치즈야! 다른 이름으로 불러 줄래?');
  for (const kind of Object.keys(PET_KINDS) as PetKind[]) {
    const last = PET_KINDS[kind].name.charCodeAt(
      PET_KINDS[kind].name.length - 1,
    );
    // 한글 완성형의 받침 번호(0이면 받침 없음)
    expect((last - 0xac00) % 28).toBe(0);
    expect(askNameLine(kind)).toContain(`${PET_KINDS[kind].name}야!`);
  }
});
