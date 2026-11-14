// 관리자 화면이 api를 부르는 함수와 실패를 안내 문구로 바꾸는 함수
import { WebAuthnError } from '@simplewebauthn/browser';
import type { ChannelKey } from '@starlit-days/shared';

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
    '등록 링크가 지났거나 이미 쓴 링크입니다. 서버에서 새 링크를 만들어 주세요.',
  'enrollment-failed':
    '패스키를 등록하지 못했습니다. 생체 인식이나 PIN으로 확인하는 패스키인지 확인해 주세요.',
  'login-failed':
    '로그인하지 못했습니다. 등록한 패스키인지 확인하고 다시 시도해 주세요.',
  'invalid-range':
    '기간을 다시 확인해 주세요. 시작 날짜는 끝 날짜보다 늦을 수 없습니다.',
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
      return '이 인증기에는 이미 등록한 패스키가 있습니다.';
    }
    // 브라우저는 취소, 시간 초과, 다른 오류를 모두 NotAllowedError로 알린다
    if ((error.cause as Error | undefined)?.name === 'NotAllowedError') {
      return '패스키 확인을 취소했거나 시간이 지났습니다. 다시 시도해 주세요.';
    }
  }
  return '문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
}
