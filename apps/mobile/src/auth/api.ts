// 앱 로그인·내 정보·나와 펫 모습·펫 이름·하루 시각·계정 삭제 api를 부른다. 실패하면 ApiError를 던진다
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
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

export type AuthResult =
  { status: 'signed-in'; token: string } | { status: 'signup-required' };

// 회원이 펫마다 지은 이름. 없는 펫은 아직 이름을 묻지 않았고, null이면 「그대로 둘래」라 기본 이름을 쓴다
export type PetNames = Partial<Record<PetKind, string | null>>;

// avatar가 null이면 아직 나·펫 모습을, dayStartHour가 null이면 아직 하루가 바뀌는 시각을 고르지 않았다
export type Me = {
  id: number;
  createdAt: string;
  avatar: Avatar | null;
  petNames: PetNames;
  dayStartHour: number | null;
  timeZone: string | null;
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

// 회원이면 세션 토큰, 아니면 signup-required(서버는 아무것도 저장하지 않는다)
export function loginWithGoogle(idToken: string): Promise<AuthResult> {
  return request('POST', '/auth/google', { body: { idToken } });
}

// 「만 14세 이상」을 체크한 뒤에만 부른다
export async function signupWithGoogle(idToken: string): Promise<string> {
  const result = await request<AuthResult>('POST', '/auth/google/signup', {
    body: { idToken, ageConfirmed: true },
  });
  if (result.status !== 'signed-in') throw new ApiError(500, undefined);
  return result.token;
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
