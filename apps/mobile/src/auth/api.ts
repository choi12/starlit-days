// 앱 로그인(웹 체험판의 체험해 보기 포함)·내 정보·나와 펫 모습·펫 이름·이용 규칙 동의·닉네임·하루 시각·계정 삭제 api를 부른다. 실패하면 ApiError를 던진다
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
import type { ReportReason } from '@starlit-days/shared';
import { API_URL } from '../config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(`api ${status}${code ? ` ${code}` : ''}`);
  }
}

// 세션이 없거나 끝났다는 답. 앱은 구글로 화면 없이 다시 로그인해 본다
export function isUnauthenticated(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

// 관리자가 정지한 회원이라는 답. 정지 중에는 내 정보와 계정 삭제만 부를 수 있다
export function isSuspended(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 403 &&
    error.code === 'suspended'
  );
}

// signup-blocked는 지운 계정이라 until까지 같은 구글 계정으로 다시 가입할 수 없다는 뜻이다
export type AuthResult =
  | { status: 'signed-in'; token: string }
  | { status: 'signup-required' }
  | { status: 'signup-blocked'; until: string };

// 회원이 펫마다 지은 이름. 없는 펫은 아직 이름을 묻지 않았고, null이면 「그대로 둘래」라 기본 이름을 쓴다
export type PetNames = Partial<Record<PetKind, string | null>>;

// avatar가 null이면 아직 나·펫 모습을, dayStartHour가 null이면 아직 하루가 바뀌는 시각을 고르지 않았다.
// nickname이 null이면 아직 닉네임을 짓지 않았고, rulesVersion은 가장 최근에 동의한 이용 규칙 판이다(없으면 null).
// nicknameRemoved는 관리자가 신고를 처리하며 닉네임을 지웠고 아직 새로 짓지 않았다는 뜻이다.
// suspension은 관리자가 정지한 회원의 끝나는 때와 어긴 이용 규칙이고, 있으면 정지 화면만 보인다.
// friends는 친구 화면에서 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지다.
// demo는 웹 체험판의 체험 계정이면 그 마을이 지워지는 때다
export type Me = {
  id: number;
  createdAt: string;
  suspension: { endsAt: string; reason: ReportReason } | null;
  avatar: Avatar | null;
  nickname: string | null;
  nicknameRemoved: boolean;
  rulesVersion: string | null;
  // 친구가 나를 찾는 핸들(@ 없이 소문자). 가입할 때 서버가 만들어 늘 있다
  handle: string;
  petNames: PetNames;
  dayStartHour: number | null;
  timeZone: string | null;
  friends: boolean;
  demo: { expiresAt: string } | null;
};

export type DaySettings = { dayStartHour: number; timeZone: string };

// 다른 기능의 api 파일(할 일 등)도 이 함수로 부른다
export async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  { token, body }: { token?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data: unknown = await res.json().catch(() => null);
    const code =
      data && typeof data === 'object' && 'error' in data
        ? String(data.error)
        : undefined;
    throw new ApiError(res.status, code);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// 회원이면 세션 토큰, 아니면 signup-required(서버는 아무것도 저장하지 않는다), 지운 계정이면 signup-blocked
export function loginWithGoogle(idToken: string): Promise<AuthResult> {
  return request('POST', '/auth/google', { body: { idToken } });
}

// 「만 14세 이상」을 체크한 뒤에만 부른다. 다시 가입을 막는 계정이면 403 signup-blocked다
export async function signupWithGoogle(idToken: string): Promise<string> {
  const result = await request<AuthResult>('POST', '/auth/google/signup', {
    body: { idToken, ageConfirmed: true },
  });
  if (result.status !== 'signed-in') throw new ApiError(500, undefined);
  return result.token;
}

// 가입 요청에 다시 가입을 막는 계정이라는 답. 로그인이 먼저 signup-blocked를 주니 동시 요청 같은 드문 경우다
export function isSignupBlocked(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 403 &&
    error.code === 'signup-blocked'
  );
}

// 웹 체험판의 「체험해 보기」. 서버가 이 방문자만의 체험 마을을 만들고 세션 토큰을 준다.
// timeZone은 기기 시간대로, 미리 채운 기록의 날짜 기준이다. 붐비면 429 demo-busy다
export async function startDemo(timeZone: string): Promise<string> {
  const { token } = await request<{ token: string }>('POST', '/demo/sessions', {
    body: { timeZone },
  });
  return token;
}

export function logout(token: string): Promise<void> {
  return request('POST', '/auth/logout', { token });
}

export function fetchMe(token: string): Promise<Me> {
  return request('GET', '/me', { token });
}

// 처음 고를 때와 바꿀 때 같은 요청이다
export function saveAvatar(token: string, avatar: Avatar): Promise<void> {
  return request('PUT', '/me/avatar', { token, body: avatar });
}

// 방에서 펫이 물은 이름에 답할 때와 꾸미기에서 바꿀 때 같은 요청이다. name이 null이면 기본 이름을 쓴다
export function savePetName(
  token: string,
  pet: PetKind,
  name: string | null,
): Promise<void> {
  return request('PUT', `/me/pet-names/${pet}`, { token, body: { name } });
}

// 닉네임 화면에서 보여 준 이용 규칙의 판으로 동의한다. 지금 판이 아니면 409 rules-outdated다
export function agreeToRules(token: string, version: string): Promise<void> {
  return request('PUT', '/me/rules-agreement', { token, body: { version } });
}

// 처음 지을 때와 바꿀 때 같은 요청이다. 금칙어가 있으면 400 banned-word, 지금 판에 동의하지 않았으면 409 rules-required다
export function saveNickname(token: string, nickname: string): Promise<void> {
  return request('PUT', '/me/nickname', { token, body: { nickname } });
}

// 설정에서 바꾼다. 금칙어가 있으면 400 banned-word, 다른 회원이 쓰고 있으면 409 handle-taken이다
export function saveHandle(token: string, handle: string): Promise<void> {
  return request('PUT', '/me/handle', { token, body: { handle } });
}

// 처음 고를 때, 설정에서 바꿀 때, 기기 시간대가 바뀌었을 때 같은 요청이다
export function saveDaySettings(
  token: string,
  settings: DaySettings,
): Promise<void> {
  return request('PUT', '/me/day-settings', { token, body: settings });
}

export function deleteAccount(token: string): Promise<void> {
  return request('DELETE', '/me', { token });
}
