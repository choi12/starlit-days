// 웹 빌드의 구글 로그인 자리. 쓰는 라이브러리가 웹을 지원하지 않아 버튼 없이 빌드만 된다(웹 체험판은 로그인을 건너뛴다)
export const googleSignInAvailable = false;

export async function signInInteractively(): Promise<string | null> {
  return null;
}

export async function signInSilently(): Promise<string | null> {
  return null;
}

export async function signOutOfGoogle(): Promise<void> {}

export async function revokeGoogleAccess(): Promise<void> {}

export function googleErrorMessage(): string | null {
  return null;
}

export function GoogleButton() {
  return null;
}
