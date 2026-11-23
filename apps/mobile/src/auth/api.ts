// 앱 로그인(웹 체험판의 체험해 보기 포함)·내 정보·나와 펫 모습·펫 이름·이용 규칙 동의·닉네임·하루 시각·계정 삭제 api를 부른다. 실패하면 ApiError를 던진다
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
import type { DemoSession, LoginResult, Me } from '@starlit-days/shared';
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

export type DaySettings = { dayStartHour: number; timeZone: string };

// 값을 끼워 넣은 api 경로. 값(번호·열쇠·핸들·날짜)은 조각마다 인코딩해 「/」·「?」·「#」가 경로를 바꾸지 못하게 한다.
// 「.」·「..」만인 조각은 인코딩해도 URL이 접으므로 깊은 주소에서 받은 값은 화면이 형식을 먼저 본다(neighbors/api.ts)
export function apiPath(
  parts: TemplateStringsArray,
  ...values: (string | number)[]
): string {
  return parts.reduce(
    (path, part, i) => path + encodeURIComponent(values[i - 1]) + part,
  );
}

// 요청 하나를 기다리는 가장 긴 시간. RN Android의 fetch는 시간 제한이 없어서, 서버가 답을 붙잡거나 망이 패킷을 버리면
// 시작 화면(내 정보 받기)이나 저장 버튼이 끝없이 기다렸다
export const REQUEST_TIMEOUT_MS = 15_000;

// 다른 기능의 api 파일(할 일 등)도 이 함수로 부른다. 시간이 다 되면 연결이 안 될 때처럼 TypeError를 던진다
// (화면은 연결을 확인하라고 알리고, 받는 요청은 망 오류처럼 다시 보낸다)
export async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  { token, body }: { token?: string; body?: unknown } = {},
): Promise<T> {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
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
  } catch (error) {
    if (signal.aborted && !(error instanceof ApiError))
      throw new TypeError('Network request timed out', { cause: error });
    throw error;
  }
}

// 회원이면 세션 토큰, 아니면 signup-required(서버는 아무것도 저장하지 않는다), 지운 계정이면 signup-blocked
export function loginWithGoogle(idToken: string): Promise<LoginResult> {
  return request('POST', '/auth/google', { body: { idToken } });
}

// 「만 14세 이상」을 체크한 뒤에만 부른다. 다시 가입을 막는 계정이면 403 signup-blocked다
export async function signupWithGoogle(idToken: string): Promise<string> {
  const result = await request<LoginResult>('POST', '/auth/google/signup', {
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
// timeZone은 기기 시간대로, 미리 채운 기록의 날짜 기준이다. 같은 IP에서 1시간에 10번을 넘으면 429다
export async function startDemo(timeZone: string): Promise<string> {
  const { token } = await request<DemoSession>('POST', '/demo/sessions', {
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
  return request('PUT', apiPath`/me/pet-names/${pet}`, {
    token,
    body: { name },
  });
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
