// 관리자 화면이 api를 부르는 함수와 실패를 안내 문구로 바꾸는 함수
import { WebAuthnError } from '@simplewebauthn/browser';
import type { ChannelKey, Goal, ReportReason } from '@starlit-days/shared';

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
// nickname은 아직 짓지 않았으면, rulesVersion(가장 늦게 동의한 이용 규칙 판)은 아직 동의하지 않았으면,
// suspendedUntil은 정지 중이 아니면 null이다
export type UserListRow = {
  id: number;
  nickname: string | null;
  createdAt: string;
  lastLoginAt: string;
  providers: 'google'[];
  rulesVersion: string | null;
  suspendedUntil: string | null;
};

// 정지 기록 한 줄. liftedAt은 일찍 풀지 않았으면 null이다
export type SuspensionRow = {
  id: number;
  reason: ReportReason;
  startsAt: string;
  endsAt: string;
  createdBy: string;
  liftedAt: string | null;
  liftedBy: string | null;
};

// 회원 한 명. suspensions는 늦게 정지한 순이고, reports는 이 회원이 신고당한 수와 그 가운데 처리할 것이다
export type UserDetail = UserListRow & {
  nicknameRemoved: boolean;
  suspensions: SuspensionRow[];
  reports: { total: number; open: number };
};

// 신고한 자리. room(이웃 방 주인)과 cheer(소식의 응원한 이웃)는 닉네임 신고, guestbook은 방명록 글 신고다
export type ReportSource = 'room' | 'guestbook' | 'cheer';

// open은 처리할 신고(먼저 들어온 순), closed는 처리한 신고(늦게 처리한 순)
export type ReportStatus = 'open' | 'closed';

// 신고 목록 한 줄. 서버가 닉네임·글 사본을 빼고 준다. 회원 번호는 탈퇴하면 null이다
export type ReportListRow = {
  id: number;
  createdAt: string;
  source: ReportSource;
  reason: ReportReason;
  reporterId: number | null;
  reportedId: number | null;
  closedAt: string | null;
  closedBy: string | null;
  removedBody: boolean;
  removedNickname: boolean;
};

// 신고 한 건. nickname·body는 신고할 때의 사본이고 current는 지금 상태다(entry는 글 신고만).
// history는 신고당한 회원이 받은 신고 수이고, 탈퇴했으면 null이다
export type ReportDetail = ReportListRow & {
  nickname: string | null;
  body: string | null;
  current: {
    member: boolean;
    nickname: string | null;
    entry: 'present' | 'removed' | 'gone' | null;
  };
  history: { total: number; open: number; removed: number } | null;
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

// 회원 한 명. 세션이 끝났으면 null, 없는 회원은 404 ApiError다
export async function fetchUser(id: string): Promise<UserDetail | null> {
  const res = await fetch(`${API}/users/${encodeURIComponent(id)}`);
  if (res.status === 401) return null;
  if (!res.ok) throw await apiError(res);
  return (await res.json()).user;
}

// 상태와 쪽(빈 값은 처리할 신고, 1쪽)의 신고 목록. 세션이 끝났으면 null
export async function fetchReports(
  status: string,
  page: string,
): Promise<(Page<ReportListRow> & { status: ReportStatus }) | null> {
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
  return (await res.json()).report;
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
