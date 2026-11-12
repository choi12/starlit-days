// 사전 신청 입력을 검증하고 저장할 값으로 정규화하는 순수 함수
export const GOALS = ['study', 'exercise', 'life', 'mind', 'other'];

// 동의문을 고치면 이 값을 바꾼다. 누가 어느 동의문에 동의했는지 남기기 위해서다.
export const CONSENT_VERSION = '2026-11-03';

export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 공개 시연 사이트라 실제 주소는 받지 않는다. 문서 예시용으로 예약된 도메인(RFC 2606)만 받는다.
const DEMO_DOMAINS = ['example.com', 'example.net', 'example.org'];
const isDemoEmail = (email) => {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return DEMO_DOMAINS.includes(domain) || domain.endsWith('.example');
};

function cleanUtm(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().slice(0, 100);
  return s || null;
}

export function parseSignup(input) {
  const body = input && typeof input === 'object' ? input : {};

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

  const utm = body.utm && typeof body.utm === 'object' ? body.utm : {};
  const value = {
    email,
    goal: GOALS.includes(body.goal) ? body.goal : null,
    newsletter: body.newsletter === true,
  };
  for (const key of UTM_KEYS) value[key] = cleanUtm(utm[key]);
  return { ok: true, value };
}
