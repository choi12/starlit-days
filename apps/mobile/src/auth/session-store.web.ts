// 웹 빌드의 세션 토큰 자리. expo-secure-store는 웹을 지원하지 않아 브라우저 저장소(localStorage)에 둔다.
// 웹 로그인은 체험판의 「체험해 보기」뿐이라 체험 계정의 토큰만 들어간다. 새로고침하거나 다시 열어도 같은 마을로 돌아온다.
// 사이트 데이터를 막은 브라우저에서는 저장소를 읽고 쓰다 던지므로 메모리에만 둔다(새로고침하면 로그아웃된다)
const KEY = 'starlit-days.session-token';

let memory: string | null = null;

export async function loadSessionToken(): Promise<string | null> {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export async function saveSessionToken(next: string): Promise<void> {
  memory = next;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    // 막힌 저장소는 메모리로 버틴다
  }
}

export async function clearSessionToken(): Promise<void> {
  memory = null;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // 막힌 저장소에는 지울 것도 없다
  }
}
