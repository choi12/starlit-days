// 관리자 화면이 api를 부르는 함수와 실패를 안내 문구로 바꾸는 함수
import { WebAuthnError } from '@simplewebauthn/browser';
import type { ChannelKey, Goal } from '@starlit-days/shared';

// 앞단 Caddy(개발에서는 Vite 개발 서버)가 /api를 떼고 api로 넘긴다
const API = '/api/admin';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(`api ${status}${code ? ` ${code}` : ''}`);
  }
}

// 같은 출처라 브라우저가 세션 쿠키와 Sec-Fetch-Site: same-origin을 붙인다
export async function postJson<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!res.ok) throw await apiError(res);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// 신청 삭제처럼 본문 없이 보내는 요청. 실패하면 ApiError를 던진다
export async function deleteRequest(path: string): Promise<void> {
  const res = await fetch(`${API}${path}`, { method: 'DELETE' });
  if (!res.ok) throw await apiError(res);
}

// 로그인한 관리자와, 서버가 신청을 예시 주소로만 받는 시연 모드인지. 세션이 없거나 끝났으면 null
export async function fetchMe(): Promise<{
  name: string;
  demo: boolean;
} | null> {
  const res = await fetch(`${API}/me`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

export type ChannelStats = {
  siteOrigin: string;
  channels: { channel: ChannelKey; sessions: number; signups: number }[];
  otherSources: { source: string; sessions: number; signups: number }[];
  otherSourceCount: number;
};

// 기간(한국 시간 YYYY-MM-DD, 빈 값은 그쪽 끝 없음)의 채널별 지표. 세션이 끝났으면 null
export async function fetchStats(
  from: string,
  to: string,
): Promise<ChannelStats | null> {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  const res = await fetch(`${API}/stats?${query}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

export type Page<T> = {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
};

// 명단 목록 한 줄. 서버가 주소를 가려서 준다
export type SignupListRow = {
  id: number;
  maskedEmail: string;
  createdAt: string;
  utmSource: string | null;
  consentVersion: string;
  newsletterOptIn: boolean;
};

// 주소로 찾은 한 건. 저장한 값을 모두 담는다
export type SignupDetail = {
  id: number;
  email: string;
  goal: Goal | null;
  newsletterOptIn: boolean;
  newsletterConsentAt: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  consentVersion: string;
  createdAt: string;
};

export type AccessLogRow = {
  id: string;
  createdAt: string;
  adminName: string;
  ip: string;
  action: string;
  detail: string | null;
  signupIds: number[];
  userIds: number[];
};

// 회원 목록 한 줄. 서버가 구글 계정 번호를 빼고 준다.
// nickname은 아직 짓지 않았으면, rulesVersion(가장 늦게 동의한 이용 규칙 판)은 아직 동의하지 않았으면 null이다
export type UserListRow = {
  id: number;
  nickname: string | null;
  createdAt: string;
  lastLoginAt: string;
  providers: 'google'[];
  rulesVersion: string | null;
};

// 쪽(빈 값은 1쪽)의 가린 명단. 세션이 끝났으면 null
export async function fetchSignups(
  page: string,
): Promise<Page<SignupListRow> | null> {
  const query = new URLSearchParams();
  if (page) query.set('page', page);
  const res = await fetch(`${API}/signups?${query}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

// 쪽(빈 값은 1쪽)의 회원 목록. total이 전체 회원 수다. 세션이 끝났으면 null
export async function fetchUsers(
  page: string,
): Promise<Page<UserListRow> | null> {
  const query = new URLSearchParams();
  if (page) query.set('page', page);
  const res = await fetch(`${API}/users?${query}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

// 기간과 쪽의 접속기록. 세션이 끝났으면 null
export async function fetchAccessLogs(
  from: string,
  to: string,
  page: string,
): Promise<Page<AccessLogRow> | null> {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (page) query.set('page', page);
  const res = await fetch(`${API}/access-logs?${query}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

async function apiError(res: Response): Promise<ApiError> {
  const data: unknown = await res.json().catch(() => null);
  const code =
    data && typeof data === 'object' && 'error' in data
      ? String(data.error)
      : undefined;
  return new ApiError(res.status, code);
}

const apiMessages: Record<string, string> = {
  'invalid-link':
    '등록 링크가 지났거나 이미 쓴 링크입니다. 이미 등록했다면 로그인하고, 아니면 서버에서 새 링크를 만들어 주세요.',
  'enrollment-failed':
    '패스키를 등록하지 못했습니다. 생체 인식이나 PIN으로 확인하는 패스키인지 확인해 주세요.',
  'login-failed':
    '로그인하지 못했습니다. 등록한 패스키인지 확인하고 다시 시도해 주세요.',
  'invalid-range':
    '기간을 다시 확인해 주세요. 시작 날짜는 끝 날짜보다 늦을 수 없습니다.',
  'invalid-page': '없는 쪽입니다.',
  'invalid-body': '주소를 다시 확인해 주세요.',
  'not-found': '이미 지워진 신청입니다. 목록을 다시 확인해 주세요.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code && error.code in apiMessages) return apiMessages[error.code];
    if (error.status === 429) {
      return '시도가 너무 많습니다. 1분 뒤 다시 시도해 주세요.';
    }
    return '서버에서 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
  }
  if (error instanceof WebAuthnError) {
    if (error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
      return '이 인증기에는 이미 등록한 패스키가 있습니다. 그 패스키로 로그인해 주세요.';
    }
    // 브라우저는 취소, 시간 초과, 다른 오류를 모두 NotAllowedError로 알린다
    if ((error.cause as Error | undefined)?.name === 'NotAllowedError') {
      return '패스키 확인을 취소했거나 시간이 지났습니다. 다시 시도해 주세요.';
    }
  }
  return '문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
}
