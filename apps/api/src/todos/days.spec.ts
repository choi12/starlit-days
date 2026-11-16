// 할 일의 오늘 계산(하루 시각, 시간대, 서머타임)과 날짜·요일 비트 도움 함수를 확인한다
import { describe, expect, it } from 'vitest';
import {
  addDays,
  fromWeekdayBits,
  isoWeekday,
  toWeekdayBits,
  todayFor,
} from './days.js';

describe('todayFor', () => {
  it('하루 시각 전이면 전날, 그 시각부터 그날이다', () => {
    // 서울 2026-11-17 03:59:59와 04:00
    const before = new Date('2026-11-16T18:59:59Z');
    const at = new Date('2026-11-16T19:00:00Z');
    expect(todayFor(before, 'Asia/Seoul', 4)).toBe('2026-11-16');
    expect(todayFor(at, 'Asia/Seoul', 4)).toBe('2026-11-17');
  });

  it('하루 시각이 자정이면 달력 날짜와 같다', () => {
    const midnight = new Date('2026-11-16T15:00:00Z'); // 서울 11-17 00:00
    expect(todayFor(midnight, 'Asia/Seoul', 0)).toBe('2026-11-17');
    expect(todayFor(new Date(midnight.getTime() - 1), 'Asia/Seoul', 0)).toBe(
      '2026-11-16',
    );
  });

  it('같은 순간도 시간대마다 날짜가 다르다', () => {
    const now = new Date('2026-11-16T20:00:00Z');
    expect(todayFor(now, 'Asia/Seoul', 0)).toBe('2026-11-17');
    expect(todayFor(now, 'America/New_York', 0)).toBe('2026-11-16');
    expect(todayFor(now, 'Pacific/Kiritimati', 0)).toBe('2026-11-17');
  });

  it('월·해가 바뀌는 날의 전날을 센다', () => {
    // 서울 2027-01-01 02:00, 하루 시각 새벽 3시
    const now = new Date('2026-12-31T17:00:00Z');
    expect(todayFor(now, 'Asia/Seoul', 3)).toBe('2026-12-31');
  });

  // 뉴욕은 2026-03-08 02:00 EST에 03:00 EDT로 건너뛴다
  it('서머타임이 시작해 시계가 건너뛰어도 하루 시각을 지나면 바뀐다', () => {
    const before = new Date('2026-03-08T06:59:59Z'); // 01:59:59 EST
    const after = new Date('2026-03-08T07:00:00Z'); // 03:00 EDT
    expect(todayFor(before, 'America/New_York', 2)).toBe('2026-03-07');
    expect(todayFor(after, 'America/New_York', 2)).toBe('2026-03-08');
    // 건너뛴 시각을 하루 시각으로 골라도 그 뒤 처음 시각에 바뀐다
    expect(todayFor(after, 'America/New_York', 3)).toBe('2026-03-08');
  });

  // 뉴욕은 2026-11-01 02:00 EDT에 01:00 EST로 돌아가 1시대가 두 번 온다
  it('서머타임이 끝나 한 시간이 겹쳐도 하루가 두 번 바뀌지 않는다', () => {
    const firstOne = new Date('2026-11-01T05:00:00Z'); // 01:00 EDT
    const secondOne = new Date('2026-11-01T06:00:00Z'); // 01:00 EST
    const beforeOne = new Date('2026-11-01T04:59:59Z'); // 00:59:59 EDT
    expect(todayFor(beforeOne, 'America/New_York', 1)).toBe('2026-10-31');
    expect(todayFor(firstOne, 'America/New_York', 1)).toBe('2026-11-01');
    expect(todayFor(secondOne, 'America/New_York', 1)).toBe('2026-11-01');
  });
});

describe('날짜와 요일', () => {
  it('날짜에 날을 더하고 뺀다', () => {
    expect(addDays('2026-11-16', 1)).toBe('2026-11-17');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('월요일은 1, 일요일은 7이다', () => {
    expect(isoWeekday('2026-11-16')).toBe(1);
    expect(isoWeekday('2026-11-21')).toBe(6);
    expect(isoWeekday('2026-11-22')).toBe(7);
  });

  it('요일 목록과 비트를 오간다', () => {
    expect(toWeekdayBits([1])).toBe(1);
    expect(toWeekdayBits([7])).toBe(64);
    expect(toWeekdayBits([1, 2, 3, 4, 5, 6, 7])).toBe(127);
    expect(fromWeekdayBits(toWeekdayBits([5, 1, 3]))).toEqual([1, 3, 5]);
  });
});
