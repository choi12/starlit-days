// 홍보 채널 목록과, 유입 경로 값(utm_source)으로 채널을 정하는 함수
export const CHANNELS = [
  'instagram',
  'tiktok',
  'youtube',
  'x',
  'threads',
] as const;

export type Channel = (typeof CHANNELS)[number];

// 집계에서 채널 자리에 오는 값. UTM 없이 들어오면 direct, 목록에 없는 값이면 other
export type ChannelKey = Channel | 'direct' | 'other';

export const CHANNEL_KEYS: readonly ChannelKey[] = [
  ...CHANNELS,
  'direct',
  'other',
];

export const CHANNEL_LABELS: Record<ChannelKey, string> = {
  instagram: '인스타그램',
  tiktok: '틱톡',
  youtube: '유튜브',
  x: 'X',
  threads: '스레드',
  direct: '직접',
  other: '기타',
};

function isChannel(value: string): value is Channel {
  return (CHANNELS as readonly string[]).includes(value);
}

// 방문·신청은 원래 값만 저장하고 집계할 때 이 규칙으로 채널을 정해서, 규칙을 바꾸면 지난 기록에도 적용된다
export function channelOf(utmSource: string | null): ChannelKey {
  const value = utmSource?.trim().toLowerCase();
  if (!value) return 'direct';
  return isChannel(value) ? value : 'other';
}

// 채널에 올릴 소개 사이트 링크. utm_source가 채널 값과 같아 channelOf가 그 채널로 센다.
// 다섯 채널 모두 소셜 게시물이라 utm_medium은 social이고, 캠페인 이름이 비면 넣지 않는다
export function channelLink(
  siteOrigin: string,
  channel: Channel,
  campaign: string,
): string {
  const url = new URL('/', siteOrigin);
  url.searchParams.set('utm_source', channel);
  url.searchParams.set('utm_medium', 'social');
  const name = campaign.trim();
  if (name) url.searchParams.set('utm_campaign', name);
  return url.href;
}
