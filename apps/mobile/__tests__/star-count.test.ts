// 보유 별을 상태 알약에 K·M으로 줄여 쓰고(소수는 버림) 화면 읽기 이름은 정확한 수로 읽는지 확인하는 테스트
import { balanceLabel, shortCount } from '../src/room/star-count';

test('1,000 아래는 그대로, 1,000부터 K, 100만부터 M이고 10 아래만 소수 한 자리를 버려서 둔다', () => {
  expect(
    [0, 7, 999, 1000, 1050, 1234, 2300, 9999, 12_345, 123_456, 999_999].map(
      shortCount,
    ),
  ).toEqual([
    '0',
    '7',
    '999',
    '1K',
    '1K',
    '1.2K',
    '2.3K',
    '9.9K',
    '12K',
    '123K',
    '999K',
  ]);
  expect([1_000_000, 1_234_567, 12_345_678].map(shortCount)).toEqual([
    '1M',
    '1.2M',
    '12M',
  ]);
});

test('마이너스도 같은 꼴로 줄인다', () => {
  expect([-3, -999, -1234].map(shortCount)).toEqual(['-3', '-999', '-1.2K']);
});

test('화면 읽기 이름은 줄이지 않은 수이고, 마이너스는 「마이너스」로 읽는다', () => {
  expect(balanceLabel(12_345)).toBe('보유 별 12345개');
  expect(balanceLabel(-3)).toBe('보유 별 마이너스 3개');
});
