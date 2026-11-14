// utm_source별 방문·신청 수를 채널별 세션·신청 수로 합친다
import { CHANNEL_KEYS, channelOf, type ChannelKey } from '@starlit-days/shared';

export type SourceCount = { source: string | null; count: number };

export type ChannelRow = {
  channel: ChannelKey;
  sessions: number;
  signups: number;
};

export type OtherSourceRow = {
  source: string;
  sessions: number;
  signups: number;
};

export type ChannelStats = {
  // 모든 채널을 정해진 순서로 담는다. 숫자가 없는 채널은 0이다
  channels: ChannelRow[];
  // 「기타」로 묶인 원래 값. 방문은 누구나 보낼 수 있어 값이 많을 수 있으므로 많은 순으로 앞의 것만 담는다
  otherSources: OtherSourceRow[];
  otherSourceCount: number;
};

export const OTHER_SOURCES_LIMIT = 20;

export function tallyChannels(
  visits: SourceCount[],
  signups: SourceCount[],
): ChannelStats {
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
