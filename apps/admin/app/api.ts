// 관리자 화면이 api를 부르는 함수와 실패를 안내 문구로 바꾸는 함수
import { WebAuthnError } from '@simplewebauthn/browser';
import type {
  AccessLogRow,
  AdminMe,
  ChannelStats,
  Page,
  ReportDetail,
  ReportPage,
  ReportResponse,
  SignupListRow,
  UserDetail,
  UserListRow,
  UserResponse,
} from '@starlit-days/shared';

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
export async function fetchMe(): Promise<AdminMe | null> {
  const res = await fetch(`${API}/me`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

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

// 회원 한 명. 세션이 끝났으면 null, 없는 회원은 404 ApiError다
export async function fetchUser(id: string): Promise<UserDetail | null> {
  const res = await fetch(`${API}/users/${encodeURIComponent(id)}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return ((await res.json()) as UserResponse).user;
}

// 상태와 쪽(빈 값은 처리할 신고, 1쪽)의 신고 목록. 세션이 끝났으면 null
export async function fetchReports(
  status: string,
  page: string,
): Promise<ReportPage | null> {
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (page) query.set('page', page);
  const res = await fetch(`${API}/reports?${query}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

// 신고 한 건. 세션이 끝났으면 null, 없는 신고는 404 ApiError다
export async function fetchReport(id: string): Promise<ReportDetail | null> {
  const res = await fetch(`${API}/reports/${encodeURIComponent(id)}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return ((await res.json()) as ReportResponse).report;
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
  'invalid-status': '없는 목록입니다.',
  'already-closed':
    '이미 처리한 신고입니다. 처리한 신고 목록에서 확인해 주세요.',
  'entry-gone':
    '지울 글이 없습니다. 이미 지워졌거나 30일이 지나 사라졌습니다. 새로 보고 다시 처리해 주세요.',
  'nickname-changed':
    '그 사이 닉네임이 바뀌었습니다. 새로 보고 다시 처리해 주세요.',
  'member-gone': '회원이 탈퇴했습니다. 새로 보고 다시 처리해 주세요.',
  'already-suspended':
    '이미 정지 중인 회원입니다. 기간을 바꾸려면 정지를 푼 뒤 다시 정지해 주세요.',
  'not-suspended': '정지 중이 아닙니다. 이미 풀었거나 기간이 끝났습니다.',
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
