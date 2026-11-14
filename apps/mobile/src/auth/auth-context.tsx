// 앱 로그인 상태(세션 토큰, 가입 대기)를 들고 로그인·가입·로그아웃·계정 삭제와 세션이 끝났을 때의 조용한 재로그인을 맡는 Context
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as api from './api';
import * as google from './google';
import {
  clearSessionToken,
  loadSessionToken,
  saveSessionToken,
} from './session-store';

// loading은 기기에 저장한 토큰을 읽는 동안이다(시작 화면이 가린다)
export type AuthStatus =
  'loading' | 'signed-out' | 'needs-signup' | 'signed-in';

type Auth = {
  status: AuthStatus;
  // 로그인 화면에 한 번 보일 안내(세션이 끝나 다시 로그인해야 할 때 등)
  notice: string | null;
  // 구글 계정 창을 띄워 로그인한다. 회원이 아니면 needs-signup이 된다. 창을 닫으면 그대로다
  signIn: () => Promise<void>;
  // 가입 화면에서 「만 14세 이상」을 체크한 뒤 부른다
  completeSignup: () => Promise<void>;
  cancelSignup: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  // 세션 토큰으로 api를 부른다. 401이면 구글로 조용히 다시 로그인해 한 번 더 부르고, 그것도 안 되면 로그아웃한다
  withSession: <T>(call: (token: string) => Promise<T>) => Promise<T>;
};

const AuthContext = createContext<Auth | null>(null);

const SESSION_ENDED = '로그인이 끝났어요. 다시 로그인해 주세요.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [notice, setNotice] = useState<string | null>(null);
  const token = useRef<string | null>(null);
  // 가입 화면에서 쓸 ID 토큰. 서버는 가입 전까지 아무것도 저장하지 않아서 앱이 들고 있는다
  const pendingIdToken = useRef<string | null>(null);
  // 여러 요청이 한꺼번에 401을 받아도 다시 로그인은 한 번만 한다
  const refreshing = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    loadSessionToken().then(
      (saved) => {
        token.current = saved;
        setStatus(saved ? 'signed-in' : 'signed-out');
      },
      () => setStatus('signed-out'),
    );
  }, []);

  async function startSession(next: string): Promise<void> {
    await saveSessionToken(next);
    token.current = next;
    pendingIdToken.current = null;
    setNotice(null);
    setStatus('signed-in');
  }

  async function endSession(message: string | null): Promise<void> {
    token.current = null;
    pendingIdToken.current = null;
    await clearSessionToken();
    setNotice(message);
    setStatus('signed-out');
  }

  async function signIn(): Promise<void> {
    const idToken = await google.signInInteractively();
    if (!idToken) return;
    const result = await api.loginWithGoogle(idToken);
    if (result.status === 'signed-in') {
      await startSession(result.token);
      return;
    }
    pendingIdToken.current = idToken;
    setNotice(null);
    setStatus('needs-signup');
  }

  async function completeSignup(): Promise<void> {
    const idToken = pendingIdToken.current;
    if (!idToken) {
      await endSession(null);
      return;
    }
    try {
      await startSession(await api.signupWithGoogle(idToken));
    } catch (error) {
      // 구글 ID 토큰은 1시간 뒤 끝나서, 가입 화면에 오래 머물렀으면 처음부터 다시 한다
      if (api.isUnauthenticated(error)) {
        await google.signOutOfGoogle();
        await endSession('가입 확인이 늦어져서 다시 로그인해야 해요.');
        return;
      }
      throw error;
    }
  }

  async function cancelSignup(): Promise<void> {
    await google.signOutOfGoogle();
    await endSession(null);
  }

  // 서버 세션은 지우지 못해도 기기에서는 로그아웃한다(서버 세션은 30일 뒤 끝난다)
  async function signOut(): Promise<void> {
    const current = token.current;
    await endSession(null);
    if (current) await api.logout(current).catch(() => undefined);
    await google.signOutOfGoogle();
  }

  async function deleteAccount(): Promise<void> {
    await withSession(api.deleteAccount);
    await endSession(null);
    await google.revokeGoogleAccess();
  }

  function refreshSession(): Promise<string | null> {
    refreshing.current ??= (async () => {
      try {
        const idToken = await google.signInSilently();
        if (!idToken) return null;
        const result = await api.loginWithGoogle(idToken);
        if (result.status !== 'signed-in') return null;
        await saveSessionToken(result.token);
        token.current = result.token;
        return result.token;
      } finally {
        refreshing.current = null;
      }
    })();
    return refreshing.current;
  }

  async function withSession<T>(
    call: (token: string) => Promise<T>,
  ): Promise<T> {
    const used = token.current;
    if (!used) throw new api.ApiError(401, 'unauthenticated');
    try {
      return await call(used);
    } catch (error) {
      if (!api.isUnauthenticated(error)) throw error;
    }
    // 그 사이 다른 요청이 새 세션을 받았으면 그것으로 한 번 더 부른다
    const fresh =
      token.current && token.current !== used
        ? token.current
        : await refreshSession();
    if (!fresh) {
      await endSession(SESSION_ENDED);
      throw new api.ApiError(401, 'unauthenticated');
    }
    return call(fresh);
  }

  return (
    <AuthContext
      value={{
        status,
        notice,
        signIn,
        completeSignup,
        cancelSignup,
        signOut,
        deleteAccount,
        withSession,
      }}
    >
      {children}
    </AuthContext>
  );
}

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('AuthProvider 밖에서 useAuth를 썼다');
  return auth;
}
