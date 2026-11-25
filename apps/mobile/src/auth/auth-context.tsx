// 앱 로그인 상태(세션 토큰, 가입 대기, 정지, 내 정보)를 들고 로그인·가입·모습과 펫 이름·이용 규칙 동의와 닉네임·하루 시각 저장·기기 시간대 알리기·로그아웃·계정 삭제와 세션이 끝났을 때의 조용한 재로그인을 맡는 Context
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
import { type Me, RULES_VERSION } from '@starlit-days/shared';
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { DEMO_ENABLED } from '../config';
import { deviceTimeZone } from '../day-settings';
import { clearSeenStars } from '../room/seen-stars';
import * as api from './api';
import * as google from './google';
import {
  clearSessionToken,
  loadSessionToken,
  saveSessionToken,
} from './session-store';
import { signupBlockedNotice } from './suspension';

// loading은 기기에 저장한 토큰과 내 정보를 읽는 동안이다(시작 화면이 가린다).
// needs-avatar는 가입했지만 나·펫 모습을 아직 고르지 않은 회원이라 꾸미기 화면에만 들어간다.
// needs-nickname은 모습 다음 단계로, 닉네임이 없거나 지금 판의 이용 규칙에 동의하지 않은 회원이다(이미 가입한 회원도 거친다).
// needs-day-start는 그다음 단계인 하루가 바뀌는 시각을 아직 고르지 않은 회원이다.
// suspended는 관리자가 정지한 회원이라 정지가 끝날 때까지 정지 화면(로그아웃·계정 삭제)만 들어간다
export type AuthStatus =
  | 'loading'
  | 'signed-out'
  | 'needs-signup'
  | 'suspended'
  | 'needs-avatar'
  | 'needs-nickname'
  | 'needs-day-start'
  | 'signed-in';

type Auth = {
  status: AuthStatus;
  // 로그인한 회원의 내 정보. signed-in인데 null이면 서버에 닿지 못해 받지 못한 것이라 「내 방」 탭이 다시 불러오기를 보인다
  me: Me | null;
  // 로그인 화면에 한 번 보일 안내(세션이 끝나 다시 로그인해야 할 때 등)
  notice: string | null;
  // 구글 계정 창을 띄워 로그인한다. 회원이 아니면 needs-signup이 된다. 창을 닫으면 그대로다
  signIn: () => Promise<void>;
  // 가입 화면에서 「만 14세 이상」을 체크한 뒤 부른다
  completeSignup: () => Promise<void>;
  // 웹 체험판의 「체험해 보기」. 구글 없이 체험 계정 세션을 받고 가입 단계(꾸미기부터)로 간다
  startDemo: () => Promise<void>;
  cancelSignup: () => Promise<void>;
  // 내 정보를 다시 받는다. 정지 중이면 suspended, 모습이나 하루 시각이 없으면 그것을 고르는 상태가 된다. 실패하면 던진다
  reloadMe: () => Promise<void>;
  // 앱이 다시 앞으로 올 때 부른다. 기기 시간대가 저장한 것과 다르면 서버에 알린다(내 정보는 다시 받지 않는다)
  refreshTimeZone: () => Promise<void>;
  // 꾸미기 화면에서 고른 모습을 저장한다. 다음 단계(닉네임, 하루 시각)가 남았으면 그 상태가 된다
  saveAvatar: (avatar: Avatar) => Promise<void>;
  // 앱에 든 판(shared의 RULES_VERSION)의 이용 규칙에 동의한다. 상태는 닉네임을 저장할 때 바뀐다
  agreeToRules: () => Promise<void>;
  // 닉네임을 저장한다. 다음 단계(하루 시각)가 남았으면 그 상태가 된다
  saveNickname: (nickname: string) => Promise<void>;
  // 설정에서 핸들을 바꾼다(normalizeHandle로 맞춘 값)
  saveHandle: (handle: string) => Promise<void>;
  // 펫 이름을 저장한다. name이 null이면 「그대로 둘래」라 기본 이름을 쓴다
  savePetName: (pet: PetKind, name: string | null) => Promise<void>;
  // 고른 하루가 바뀌는 시각을 지금 기기 시간대와 함께 저장하고 signed-in이 된다
  saveDaySettings: (dayStartHour: number) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  // 세션 토큰으로 api를 부른다. 401이면 구글로 조용히 다시 로그인해 한 번 더 부르고, 그것도 안 되면 로그아웃한다.
  // 정지 중이라는 답(403)이면 내 정보를 다시 받아 정지 화면으로 보낸다
  withSession: <T>(call: (token: string) => Promise<T>) => Promise<T>;
};

const AuthContext = createContext<Auth | null>(null);

// 조용한 재로그인도 안 될 때 로그인 화면에 보일 안내. 웹 체험판 빌드에는 구글 로그인이 없어 세션이 모두 체험 계정이고,
// 그 세션은 체험 마을이 지워질 때(7일 뒤, 마을이 가득 차면 더 일찍) 끝난다
function sessionEnded(): string {
  return DEMO_ENABLED && !google.googleSignInAvailable
    ? '체험 마을이 지워졌어요. 「체험해 보기」로 새 마을을 만들어 보세요.'
    : '로그인이 끝났어요. 다시 로그인해 주세요.';
}

// 조용한 재로그인의 결과. token이 null이면 notice를 로그인 화면에 보인다
type Refreshed = { token: string | null; notice: string };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [notice, setNotice] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const token = useRef<string | null>(null);
  // 가입 화면에서 쓸 ID 토큰. 서버는 가입 전까지 아무것도 저장하지 않아서 앱이 들고 있는다
  const pendingIdToken = useRef<string | null>(null);
  // 여러 요청이 한꺼번에 401을 받아도 다시 로그인은 한 번만 한다
  const refreshing = useRef<Promise<Refreshed> | null>(null);
  // 세션을 끝낼 때(로그아웃·계정 삭제·세션 만료)마다 는다. 그 전에 보낸 요청이 뒤늦게 401을 받아도 다시 로그인하지 않고,
  // 그 전에 시작한 다시 로그인이 받은 세션은 버린다(로그아웃했는데 새 세션이 기기에 남지 않게)
  const generation = useRef(0);
  // 여러 요청이 한꺼번에 정지 중이라는 답을 받아도 내 정보는 한 번만 다시 받는다
  const suspending = useRef<Promise<void> | null>(null);

  // 앱을 켤 때 한 번, 기기에 저장한 토큰을 읽고 내 정보를 받는다
  const restoreSession = useEffectEvent(() =>
    loadSessionToken().then(
      async (saved) => {
        token.current = saved;
        if (saved) await enter();
        else setStatus('signed-out');
      },
      () => setStatus('signed-out'),
    ),
  );
  useEffect(() => {
    restoreSession();
  }, []);

  async function startSession(next: string): Promise<void> {
    await saveSessionToken(next);
    token.current = next;
    pendingIdToken.current = null;
    setNotice(null);
    await enter();
  }

  // 세션을 얻은 뒤 내 정보를 받아 탭 화면·정지·꾸미기·닉네임·하루 시각 화면 중 어디로 갈지 정한다.
  // 서버에 닿지 못하면 탭 화면으로 보내 다시 불러오게 한다. 세션이 끝났으면 withSession이 이미 로그아웃했다
  async function enter(): Promise<void> {
    try {
      await reloadMe();
    } catch (error) {
      if (!api.isUnauthenticated(error)) setStatus('signed-in');
    }
  }

  async function reloadMe(): Promise<void> {
    const next = await syncTimeZone(await withSession(api.fetchMe));
    setMe(next);
    setStatus(statusFor(next));
  }

  // 하루 시각을 고른 회원의 기기 시간대가 저장한 것과 다르면(여행, 이사) 서버에 알린다.
  // 서버에 닿지 못하면 그대로 들어가고 다음에 내 정보를 받을 때 다시 알린다. 정지 중이면 서버가 받지 않아 알리지 않는다
  async function syncTimeZone(current: Me): Promise<Me> {
    const timeZone = deviceTimeZone();
    const { dayStartHour } = current;
    if (
      dayStartHour === null ||
      current.timeZone === timeZone ||
      current.suspension
    )
      return current;
    try {
      await withSession((token) =>
        api.saveDaySettings(token, { dayStartHour, timeZone }),
      );
      return { ...current, timeZone };
    } catch (error) {
      // 세션이 끝났으면 withSession이 이미 로그아웃했다
      if (api.isUnauthenticated(error)) throw error;
      return current;
    }
  }

  async function refreshTimeZone(): Promise<void> {
    if (!me) return;
    const next = await syncTimeZone(me);
    if (next !== me) setMe(next);
  }

  async function saveAvatar(avatar: Avatar): Promise<void> {
    await withSession((current) => api.saveAvatar(current, avatar));
    setMe((prev) => prev && { ...prev, avatar });
    setStatus(me ? statusFor({ ...me, avatar }) : 'signed-in');
  }

  async function agreeToRules(): Promise<void> {
    await withSession((current) => api.agreeToRules(current, RULES_VERSION));
    setMe((prev) => prev && { ...prev, rulesVersion: RULES_VERSION });
  }

  // 서버는 지금 판에 동의한 회원의 닉네임만 저장한다
  async function saveNickname(nickname: string): Promise<void> {
    await withSession((current) => api.saveNickname(current, nickname));
    const done = {
      nickname,
      nicknameRemoved: false,
      rulesVersion: RULES_VERSION,
    };
    setMe((prev) => prev && { ...prev, ...done });
    setStatus(me ? statusFor({ ...me, ...done }) : 'signed-in');
  }

  async function saveHandle(handle: string): Promise<void> {
    await withSession((current) => api.saveHandle(current, handle));
    setMe((prev) => prev && { ...prev, handle });
  }

  async function savePetName(pet: PetKind, name: string | null): Promise<void> {
    await withSession((current) => api.savePetName(current, pet, name));
    setMe(
      (prev) =>
        prev && { ...prev, petNames: { ...prev.petNames, [pet]: name } },
    );
  }

  async function saveDaySettings(dayStartHour: number): Promise<void> {
    const settings = { dayStartHour, timeZone: deviceTimeZone() };
    await withSession((current) => api.saveDaySettings(current, settings));
    setMe((prev) => prev && { ...prev, ...settings });
    setStatus('signed-in');
  }

  async function endSession(message: string | null): Promise<void> {
    generation.current += 1;
    refreshing.current = null;
    token.current = null;
    pendingIdToken.current = null;
    await clearSessionToken();
    setMe(null);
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
    // 지운 계정이면 다른 구글 계정을 고를 수 있게 구글 로그인을 끊고 언제 다시 가입할 수 있는지 알린다
    if (result.status === 'signup-blocked') {
      await google.signOutOfGoogle();
      setNotice(signupBlockedNotice(result.until));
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
      if (api.isSignupBlocked(error)) {
        await google.signOutOfGoogle();
        await endSession(signupBlockedNotice(null));
        return;
      }
      throw error;
    }
  }

  async function startDemo(): Promise<void> {
    await startSession(await api.startDemo(deviceTimeZone()));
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

  // 계정을 지우면 기기에 둔 그 회원의 값(마지막으로 본 별 수)도 지운다
  async function deleteAccount(): Promise<void> {
    const id = me?.id;
    await withSession(api.deleteAccount);
    if (id !== undefined) await clearSeenStars(id);
    await endSession(null);
    await google.revokeGoogleAccess();
  }

  // 새 세션 토큰. 받지 못하면 로그인 화면에 보일 안내와 함께 null이다(관리자가 지운 계정이면 다시 가입 막기 안내)
  function refreshSession(): Promise<Refreshed> {
    if (refreshing.current) return refreshing.current;
    const started = generation.current;
    const attempt = (async (): Promise<Refreshed> => {
      const idToken = await google.signInSilently();
      if (!idToken) return { token: null, notice: sessionEnded() };
      const result = await api.loginWithGoogle(idToken);
      if (result.status === 'signup-blocked') {
        await google.signOutOfGoogle();
        return { token: null, notice: signupBlockedNotice(result.until) };
      }
      if (result.status !== 'signed-in')
        return { token: null, notice: sessionEnded() };
      // 다시 로그인하는 동안 로그아웃했으면 받은 세션을 서버에서도 끝내고 버린다
      if (generation.current !== started) {
        await api.logout(result.token).catch(() => undefined);
        return { token: null, notice: sessionEnded() };
      }
      await saveSessionToken(result.token);
      token.current = result.token;
      return { token: result.token, notice: sessionEnded() };
    })().finally(() => {
      if (refreshing.current === attempt) refreshing.current = null;
    });
    refreshing.current = attempt;
    return attempt;
  }

  // 정지 중이라는 답을 받은 뒤 내 정보를 다시 받아 정지 화면으로 간다. 못 받으면 다음 요청에서 다시 한다
  function enterSuspension(): void {
    suspending.current ??= reloadMe()
      .catch(() => undefined)
      .finally(() => {
        suspending.current = null;
      });
  }

  async function withSession<T>(
    call: (token: string) => Promise<T>,
  ): Promise<T> {
    const used = token.current;
    const started = generation.current;
    if (!used) throw new api.ApiError(401, 'unauthenticated');
    // 그 사이 로그아웃했으면 이미 로그인 화면이다. 성공한 응답도 버려서(받은 내 정보로 로그인 상태가 되살아나지 않게)
    // 세션이 끝난 요청처럼 끝내고, 다시 로그인하지도, 세션이 끝났다고 알리지도 않는다
    const ended = () => generation.current !== started;
    try {
      const result = await call(used);
      if (ended()) throw new api.ApiError(401, 'unauthenticated');
      return result;
    } catch (error) {
      if (api.isSuspended(error)) enterSuspension();
      if (!api.isUnauthenticated(error)) throw error;
    }
    if (ended()) throw new api.ApiError(401, 'unauthenticated');
    // 그 사이 다른 요청이 새 세션을 받았으면 그것으로 한 번 더 부른다
    const fresh =
      token.current && token.current !== used
        ? { token: token.current, notice: sessionEnded() }
        : await refreshSession();
    if (ended()) throw new api.ApiError(401, 'unauthenticated');
    if (!fresh.token) {
      await endSession(fresh.notice);
      throw new api.ApiError(401, 'unauthenticated');
    }
    try {
      const result = await call(fresh.token);
      if (ended()) throw new api.ApiError(401, 'unauthenticated');
      return result;
    } catch (error) {
      if (api.isSuspended(error)) enterSuspension();
      throw error;
    }
  }

  return (
    <AuthContext
      value={{
        status,
        notice,
        me,
        signIn,
        completeSignup,
        startDemo,
        cancelSignup,
        reloadMe,
        refreshTimeZone,
        saveAvatar,
        agreeToRules,
        saveNickname,
        saveHandle,
        savePetName,
        saveDaySettings,
        signOut,
        deleteAccount,
        withSession,
      }}
    >
      {children}
    </AuthContext>
  );
}

// 정지 중이면 suspended, 아니면 내 정보에서 아직 고르지 않은 것(모습 → 닉네임·이용 규칙 → 하루 시각 순서)을 고르는 상태
function statusFor(me: Me): AuthStatus {
  if (me.suspension) return 'suspended';
  if (!me.avatar) return 'needs-avatar';
  if (me.nickname === null || me.rulesVersion !== RULES_VERSION)
    return 'needs-nickname';
  if (me.dayStartHour === null) return 'needs-day-start';
  return 'signed-in';
}

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('AuthProvider 밖에서 useAuth를 썼다');
  return auth;
}
