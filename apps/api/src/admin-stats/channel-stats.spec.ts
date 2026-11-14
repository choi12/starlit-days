// utm_source별 숫자를 채널별 세션·신청으로 합치는지 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { OTHER_SOURCES_LIMIT, tallyChannels } from './channel-stats.js';

describe('tallyChannels', () => {
  it('숫자가 없어도 모든 채널을 정해진 순서로 0으로 담는다', () => {
    expect(tallyChannels([], [])).toEqual({
      channels: [
        { channel: 'instagram', sessions: 0, signups: 0 },
        { channel: 'tiktok', sessions: 0, signups: 0 },
        { channel: 'youtube', sessions: 0, signups: 0 },
        { channel: 'x', sessions: 0, signups: 0 },
        { channel: 'threads', sessions: 0, signups: 0 },
        { channel: 'direct', sessions: 0, signups: 0 },
        { channel: 'other', sessions: 0, signups: 0 },
      ],
      otherSources: [],
      otherSourceCount: 0,
    });
  });

  it('같은 채널의 표기가 달라도 합치고, UTM 없는 값은 직접, 목록에 없는 값은 기타로 센다', () => {
    const stats = tallyChannels(
      [
        { source: 'instagram', count: 10 },
        { source: 'Instagram', count: 2 },
        { source: null, count: 5 },
        { source: 'ig', count: 3 },
      ],
      [
        { source: 'INSTAGRAM', count: 4 },
        { source: null, count: 1 },
        { source: 'IG', count: 1 },
        { source: 'newsletter', count: 2 },
      ],
    );
    const byChannel = Object.fromEntries(
      stats.channels.map(({ channel, ...counts }) => [channel, counts]),
    );
    expect(byChannel.instagram).toEqual({ sessions: 12, signups: 4 });
    expect(byChannel.direct).toEqual({ sessions: 5, signups: 1 });
    expect(byChannel.other).toEqual({ sessions: 3, signups: 3 });
    expect(stats.otherSources).toEqual([
      { source: 'ig', sessions: 3, signups: 1 },
      { source: 'newsletter', sessions: 0, signups: 2 },
    ]);
    expect(stats.otherSourceCount).toBe(2);
  });

  it('기타의 원래 값은 많은 순으로 앞의 것만 담고 전체 개수를 함께 준다', () => {
    const visits = Array.from({ length: OTHER_SOURCES_LIMIT + 5 }, (_, i) => ({
      source: `junk-${i}`,
      count: i + 1,
    }));
    const stats = tallyChannels(visits, []);
    expect(stats.otherSources).toHaveLength(OTHER_SOURCES_LIMIT);
    expect(stats.otherSources[0]).toEqual({
      source: `junk-${OTHER_SOURCES_LIMIT + 4}`,
      sessions: OTHER_SOURCES_LIMIT + 5,
      signups: 0,
    });
    expect(stats.otherSourceCount).toBe(OTHER_SOURCES_LIMIT + 5);
  });
});
