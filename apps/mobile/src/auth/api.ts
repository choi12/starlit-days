// 앱 로그인·내 정보·계정 삭제 api를 부른다. 실패하면 ApiError를 던진다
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

export type Me = { id: number; createdAt: string };

async function request<T>(
  method: 'GET' | 'POST' | 'DELETE',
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

export function deleteAccount(token: string): Promise<void> {
  return request('DELETE', '/me', { token });
}
