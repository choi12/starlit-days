// 방명록 글을 쓴 때를 「방금」·「n분 전」·「n시간 전」·「n일 전」으로 나타내는지 확인하는 테스트
import { timeAgo } from '../src/guestbook/time-ago';

const NOW = Date.parse('2026-11-18T03:00:00.000Z');
const at = (ms: number) => new Date(NOW - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

test('1분 전까지는 「방금」, 1시간 전까지는 분, 하루 전까지는 시간, 그 뒤는 날로 센다', () => {
  expect(timeAgo(at(0), NOW)).toBe('방금');
  expect(timeAgo(at(MINUTE - 1), NOW)).toBe('방금');
  expect(timeAgo(at(MINUTE), NOW)).toBe('1분 전');
  expect(timeAgo(at(HOUR - 1), NOW)).toBe('59분 전');
  expect(timeAgo(at(HOUR), NOW)).toBe('1시간 전');
  expect(timeAgo(at(DAY - 1), NOW)).toBe('23시간 전');
  expect(timeAgo(at(DAY), NOW)).toBe('1일 전');
  expect(timeAgo(at(29 * DAY + 23 * HOUR), NOW)).toBe('29일 전');
});

test('기기 시계가 늦어 쓴 때가 지금보다 뒤여도 「방금」이다', () => {
  expect(timeAgo(at(-5 * MINUTE), NOW)).toBe('방금');
});
