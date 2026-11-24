// 사전 신청 입력을 검증하고 저장할 값으로 정규화하는 순수 함수
import { parseUtm, type Utm } from './utm.ts';

export const GOALS = ['study', 'exercise', 'life', 'mind', 'other'] as const;

// 동의문을 고치면 이 값을 바꾼다. 누가 어느 동의문에 동의했는지 남기기 위해서다.
export const CONSENT_VERSION = '2026-11-24';

export type Goal = (typeof GOALS)[number];

// 소개 사이트 신청 폼에 보이는 이름과 같다
export const GOAL_LABELS: Record<Goal, string> = {
  study: '공부',
  exercise: '운동',
  life: '생활 습관',
  mind: '마음',
  other: '그 밖에',
};

export type Signup = {
  email: string;
  goal: Goal | null;
  newsletter: boolean;
} & Utm;

export type SignupError = 'email' | 'age' | 'privacy';

export type SignupResult =
  | { ok: true; value: Signup }
  | { ok: false; bot: true }
  | { ok: false; error: SignupError };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 저장할 때와 관리자가 찾을 때 같은 모양이 되게 앞뒤 공백을 떼고 소문자로 바꾼다
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// 공개 시연에서 받는 주소인지 본다. 문서 예시용으로 예약된 도메인(RFC 2606)만 시연 주소로 본다.
const DEMO_DOMAINS = ['example.com', 'example.net', 'example.org'];
export function isDemoEmail(email: string) {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return DEMO_DOMAINS.includes(domain) || domain.endsWith('.example');
}

const isGoal = (value: unknown): value is Goal =>
  (GOALS as readonly unknown[]).includes(value);

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

export function parseSignup(input: unknown): SignupResult {
  const body = asRecord(input);

  // 사람에게는 보이지 않는 칸이다. 채워져 있으면 봇이다.
  if (typeof body.website === 'string' && body.website.trim() !== '')
    return { ok: false, bot: true };

  const email =
    typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  if (email.length > 254 || !EMAIL_RE.test(email))
    return { ok: false, error: 'email' };
  if (body.ageConfirmed !== true) return { ok: false, error: 'age' };
  if (body.privacyConsent !== true) return { ok: false, error: 'privacy' };

  return {
    ok: true,
    value: {
      email,
      goal: isGoal(body.goal) ? body.goal : null,
      newsletter: body.newsletter === true,
      ...parseUtm(body.utm),
    },
  };
}
