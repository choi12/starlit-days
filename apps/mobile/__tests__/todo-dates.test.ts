// 할 일 화면의 날짜 계산(더하기, 요일, 주의 월요일, 달력 칸)과 한국어 이름을 확인하는 테스트
import {
  addDays,
  addMonths,
  dateLabel,
  isoWeekday,
  mondayOf,
  monthLabel,
  monthWeeks,
  repeatLabel,
  shortDateLabel,
} from '../src/todos/dates';

test('날짜에 날을 더하고 요일과 그 주의 월요일을 센다', () => {
  expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  expect(isoWeekday('2026-11-16')).toBe(1);
  expect(isoWeekday('2026-11-22')).toBe(7);
  expect(mondayOf('2026-11-18')).toBe('2026-11-16');
  expect(mondayOf('2026-11-22')).toBe('2026-11-16');
  expect(mondayOf('2026-11-16')).toBe('2026-11-16');
});

test('날짜·반복·달 이름', () => {
  expect(dateLabel('2026-11-18')).toBe('11월 18일 수요일');
  expect(shortDateLabel('2026-01-05')).toBe('1월 5일');
  expect(repeatLabel([1, 2, 3, 4, 5, 6, 7])).toBe('매일');
  expect(repeatLabel([1, 3, 5])).toBe('매주 월·수·금');
  expect(monthLabel('2026-11')).toBe('2026년 11월');
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(addMonths('2026-01', -1)).toBe('2025-12');
});

test('달력은 월요일부터이고 그 달이 아닌 칸은 비운다', () => {
  // 2026-11-01은 일요일, 30일은 월요일이다
  const weeks = monthWeeks('2026-11');
  expect(weeks).toHaveLength(6);
  expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
  expect(weeks[5]).toEqual(['2026-11-30', null, null, null, null, null, null]);
  expect(weeks.flat().filter(Boolean)).toHaveLength(30);
  // 2027-02-01은 월요일이고 28일로 네 주에 꼭 맞는다
  expect(monthWeeks('2027-02')).toHaveLength(4);
});
