// 사전 신청 입력을 검증하고 저장할 값으로 정규화하는 순수 함수
export const GOALS = ['study', 'exercise', 'life', 'mind', 'other'] as const;

// 동의문을 고치면 이 값을 바꾼다. 누가 어느 동의문에 동의했는지 남기기 위해서다.
export const CONSENT_VERSION = '2026-11-03';

export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
] as const;

export type Goal = (typeof GOALS)[number];
export type UtmKey = (typeof UTM_KEYS)[number];

export type Signup = {
  email: string;
  goal: Goal | null;
  newsletter: boolean;
} & Record<UtmKey, string | null>;

export type SignupError = 'email' | 'demo' | 'age' | 'privacy';

export type SignupResult =
  | { ok: true; value: Signup }
  | { ok: false; bot: true }
  | { ok: false; error: SignupError };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 공개 시연 사이트라 실제 주소는 받지 않는다. 문서 예시용으로 예약된 도메인(RFC 2606)만 받는다.
const DEMO_DOMAINS = ['example.com', 'example.net', 'example.org'];
const isDemoEmail = (email: string) => {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return DEMO_DOMAINS.includes(domain) || domain.endsWith('.example');
};

const isGoal = (value: unknown): value is Goal =>
  (GOALS as readonly unknown[]).includes(value);

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

function cleanUtm(raw: unknown) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().slice(0, 100);
  return s || null;
}

export function parseSignup(input: unknown): SignupResult {
  const body = asRecord(input);

  // 사람에게는 보이지 않는 칸이다. 채워져 있으면 봇이다.
  if (typeof body.website === 'string' && body.website.trim() !== '')
    return { ok: false, bot: true };

  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_RE.test(email))
    return { ok: false, error: 'email' };
  if (!isDemoEmail(email)) return { ok: false, error: 'demo' };
  if (body.ageConfirmed !== true) return { ok: false, error: 'age' };
  if (body.privacyConsent !== true) return { ok: false, error: 'privacy' };

  const utm = asRecord(body.utm);
  const utmValues = Object.fromEntries(
    UTM_KEYS.map((key) => [key, cleanUtm(utm[key])]),
  ) as Record<UtmKey, string | null>;
  return {
    ok: true,
    value: {
      email,
      goal: isGoal(body.goal) ? body.goal : null,
      newsletter: body.newsletter === true,
      ...utmValues,
    },
  };
}
