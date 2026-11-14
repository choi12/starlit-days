// 웹 빌드의 세션 토큰 자리. expo-secure-store는 웹을 지원하지 않고 웹에는 아직 로그인이 없어서 메모리에만 둔다
let token: string | null = null;

export async function loadSessionToken(): Promise<string | null> {
  return token;
}

export async function saveSessionToken(next: string): Promise<void> {
  token = next;
}

export async function clearSessionToken(): Promise<void> {
  token = null;
}
