// 하루가 바뀌는 시각과 기기 시간대 검사를 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { daySettingsBody, resolveTimeZone } from './day-settings.js';

describe('resolveTimeZone', () => {
  it('아는 시간대는 대소문자를 맞춘 이름을 돌려준다', () => {
    expect(resolveTimeZone('Asia/Seoul')).toBe('Asia/Seoul');
    expect(resolveTimeZone('america/new_york')).toBe('America/New_York');
    expect(resolveTimeZone('UTC')).toBe('UTC');
  });

  it('오프셋 꼴은 −12:00~+14:00만 받고 ±HH:MM으로 맞춘다', () => {
    for (const [name, resolved] of [
      ['+09:00', '+09:00'],
      ['+0900', '+09:00'],
      ['-12:00', '-12:00'],
      ['+14:00', '+14:00'],
      ['-00:00', '+00:00'],
    ])
      expect(resolveTimeZone(name), name).toBe(resolved);
    for (const name of ['-12:01', '+14:01', '-23:59', '+23:59'])
      expect(resolveTimeZone(name), name).toBeNull();
  });

  it('모르는 시간대는 null이다', () => {
    expect(resolveTimeZone('Mars/Olympus_Mons')).toBeNull();
    expect(resolveTimeZone('Seoul')).toBeNull();
    expect(resolveTimeZone('')).toBeNull();
  });
});

describe('daySettingsBody', () => {
  it('자정부터 새벽 6시까지의 정수 시각과 아는 시간대를 받는다', () => {
    for (const dayStartHour of [0, 4, 6]) {
      expect(
        daySettingsBody.parse({ dayStartHour, timeZone: 'asia/seoul' }),
      ).toEqual({ dayStartHour, timeZone: 'Asia/Seoul' });
    }
  });

  it('범위 밖이거나 정수가 아닌 시각은 받지 않는다', () => {
    for (const dayStartHour of [-1, 7, 1.5, '4', null]) {
      expect(
        daySettingsBody.safeParse({ dayStartHour, timeZone: 'Asia/Seoul' })
          .success,
      ).toBe(false);
    }
  });

  it('모르거나 너무 긴 시간대는 받지 않는다', () => {
    for (const timeZone of ['Mars/Olympus_Mons', '', 'A'.repeat(65), 9]) {
      expect(
        daySettingsBody.safeParse({ dayStartHour: 0, timeZone }).success,
      ).toBe(false);
    }
  });
});
