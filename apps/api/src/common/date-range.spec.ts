// 관리자 화면(채널 지표·접속기록)의 기간을 한국 시간 날짜 경계로 바꾸는지 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { describeRange, parseRange } from './date-range.js';

describe('parseRange', () => {
  it('기간이 없으면 양쪽 끝을 두지 않는다', () => {
    expect(parseRange({})).toEqual({ start: null, end: null });
  });

  it('시작 날짜는 한국 시간 0시부터, 끝 날짜는 그다음 날 한국 시간 0시 전까지다', () => {
    expect(parseRange({ from: '2026-11-01', to: '2026-11-14' })).toEqual({
      start: new Date('2026-10-31T15:00:00Z'),
      end: new Date('2026-11-14T15:00:00Z'),
    });
  });

  it('시작과 끝이 같은 날이면 그 하루다', () => {
    expect(parseRange({ from: '2026-12-31', to: '2026-12-31' })).toEqual({
      start: new Date('2026-12-30T15:00:00Z'),
      end: new Date('2026-12-31T15:00:00Z'),
    });
  });

  it('한쪽만 있으면 그쪽 끝만 둔다', () => {
    expect(parseRange({ from: '2026-11-01' })).toEqual({
      start: new Date('2026-10-31T15:00:00Z'),
      end: null,
    });
    expect(parseRange({ to: '2026-11-01' })).toEqual({
      start: null,
      end: new Date('2026-11-01T15:00:00Z'),
    });
  });

  it('시작이 끝보다 늦으면 거절한다', () => {
    expect(parseRange({ from: '2026-11-15', to: '2026-11-14' })).toBeNull();
  });

  it('날짜 모양이 아니거나 없는 날짜, 같은 값을 두 번 보내면 거절한다', () => {
    for (const query of [
      { from: '' },
      { from: '2026-11-1' },
      { from: '2026/11/01' },
      { from: '2026-02-29' },
      { to: '2026-11-14T00:00:00Z' },
      { from: ['2026-11-01', '2026-11-02'] },
    ]) {
      expect(parseRange(query), JSON.stringify(query)).toBeNull();
    }
  });
});

describe('describeRange', () => {
  it('접속기록에 남길 기간을 날짜 그대로 적는다', () => {
    expect(describeRange({})).toBe('전체 기간');
    expect(describeRange({ from: '2026-11-01', to: '2026-11-14' })).toBe(
      '2026-11-01 ~ 2026-11-14',
    );
    expect(describeRange({ from: '2026-11-01' })).toBe('2026-11-01 ~ 지금');
    expect(describeRange({ to: '2026-11-14' })).toBe('처음 ~ 2026-11-14');
  });
});
