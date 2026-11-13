// 홍보 링크의 유입 경로 값(UTM)을 저장할 값으로 정리하는 순수 함수
export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
] as const;

export type UtmKey = (typeof UTM_KEYS)[number];
export type Utm = Record<UtmKey, string | null>;

function cleanUtm(raw: unknown) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().slice(0, 100);
  return s || null;
}

// 누구나 보낼 수 있는 값이라 거절하지 않고, 글자가 아니거나 빈 값은 null로 둔다. 객체가 아니면 모두 null이다.
export function parseUtm(input: unknown): Utm {
  const raw =
    input && typeof input === 'object'
      ? (input as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    UTM_KEYS.map((key) => [key, cleanUtm(raw[key])]),
  ) as Utm;
}
