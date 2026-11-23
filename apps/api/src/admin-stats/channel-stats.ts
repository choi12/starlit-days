// utm_source별 방문·신청 수를 채널별 세션·신청 수로 합친다
import {
  CHANNEL_KEYS,
  type ChannelKey,
  type ChannelRow,
  type ChannelStats,
  channelOf,
  type OtherSourceRow,
} from '@starlit-days/shared';

export type SourceCount = { source: string | null; count: number };

// 채널별 지표에서 관리자 화면에 줄 사이트 주소를 뺀 것
export type ChannelCounts = Omit<ChannelStats, 'siteOrigin'>;

export const OTHER_SOURCES_LIMIT = 20;

export function tallyChannels(
  visits: SourceCount[],
  signups: SourceCount[],
): ChannelCounts {
  const channels = new Map<ChannelKey, ChannelRow>(
    CHANNEL_KEYS.map((channel) => [
      channel,
      { channel, sessions: 0, signups: 0 },
    ]),
  );
  // DB는 대소문자를 가리지 않고 묶어 두 표가 서로 다른 표기를 돌려줄 수 있어서, 소문자로 다시 묶는다
  const others = new Map<string, OtherSourceRow>();

  const add = (rows: SourceCount[], field: 'sessions' | 'signups') => {
    for (const { source, count } of rows) {
      const channel = channelOf(source);
      channels.get(channel)![field] += count;
      if (channel !== 'other' || source === null) continue;
      const key = source.trim().toLowerCase();
      const other = others.get(key) ?? { source, sessions: 0, signups: 0 };
      other[field] += count;
      others.set(key, other);
    }
  };
  add(visits, 'sessions');
  add(signups, 'signups');

  const otherSources = [...others.values()].sort(
    (a, b) =>
      b.sessions - a.sessions ||
      b.signups - a.signups ||
      a.source.localeCompare(b.source),
  );
  return {
    channels: [...channels.values()],
    otherSources: otherSources.slice(0, OTHER_SOURCES_LIMIT),
    otherSourceCount: otherSources.length,
  };
}
