// 로그인 상태 흐름(가입, 모습·닉네임과 이용 규칙·하루 시각 고르기, 기기 시간대 알리기, 세션이 끝났을 때 조용한 재로그인, 정지, 지운 계정의 다시 가입 막기, 로그아웃, 계정 삭제)을 가짜 구글·가짜 api로 확인하는 테스트
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { createRef, useImperativeHandle } from 'react';
import { Text } from 'react-native';

import HomeScreen from '../src/app/(tabs)/todos';
import { ApiError, request } from '../src/auth/api';
import { AuthProvider, useAuth } from '../src/auth/auth-context';
import * as google from '../src/auth/google';
import { mockApi } from '../test-support/mock-api';
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

// 웹 빌드(구글 로그인 없음)는 테스트가 googleSignInAvailable을 바꾼다
jest.mock('../src/auth/google', () => ({
  __esModule: true,
  googleSignInAvailable: true,
  signInInteractively: jest.fn(),
  signInSilently: jest.fn(),
  signOutOfGoogle: jest.fn(),
  revokeGoogleAccess: jest.fn(),
  googleErrorMessage: () => null,
}));

// 웹 체험판 빌드는 테스트가 켠다
jest.mock('../src/config', () => ({
  ...jest.requireActual('../src/config'),
  DEMO_ENABLED: false,
}));
const config = jest.requireMock<{ DEMO_ENABLED: boolean }>('../src/config');
const googleModule = jest.requireMock<{ googleSignInAvailable: boolean }>(
  '../src/auth/google',
);

// 기기 보안 저장소 대신 메모리
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockStore.delete(key);
  },
}));

jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    push: jest.fn(),
  },
  useIsFocused: () => true,
}));

// 기기 시간대. 테스트마다 서울로 돌려 둔다
let mockDeviceTimeZone = 'Asia/Seoul';
jest.mock('../src/day-settings', () => ({
  ...jest.requireActual('../src/day-settings'),
  deviceTimeZone: () => mockDeviceTimeZone,
}));

const mocked = jest.mocked(google);
// 모습·닉네임·하루 시각을 고르고 지금 이용 규칙에 동의한 회원과 막 가입한 회원의 내 정보
const ME = {
  id: 7,
  createdAt: '2026-11-15T03:00:00.000Z',
  avatar: DEFAULT_AVATARS.m,
  nickname: '별빛',
  nicknameRemoved: false,
  suspension: null,
  rulesVersion: RULES_VERSION,
  petNames: {},
  dayStartHour: 0,
  timeZone: 'Asia/Seoul',
  handle: 'user_3f9a0c7b21',
  friends: false,
};
const NEW_ME = {
  ...ME,
  avatar: null,
  nickname: null,
  rulesVersion: null,
  dayStartHour: null,
  timeZone: null,
};
// 홈이 받는 오늘 할 일
const TODAY = {
  today: '2026-11-18',
  date: '2026-11-18',
  todos: [
    {
      id: 1,
      title: '물 마시기',
      date: '2026-11-18',
      weekdays: null,
      done: false,
    },
  ],
  overdue: [],
};
// 테스트가 Context의 함수를 직접 부른다
const authRef = createRef<ReturnType<typeof useAuth>>();

function Probe() {
  const auth = useAuth();
  useImperativeHandle(authRef, () => auth);
  return (
    <>
      <Text testID="status">{auth.status}</Text>
      <Text testID="notice">{auth.notice ?? ''}</Text>
    </>
  );
}

// 루트 레이아웃처럼 로그인 상태일 때만 홈을 연다
function SignedInHome() {
  return useAuth().status === 'signed-in' ? (
    <SafeArea>
      <TestQuery>
        <HomeScreen />
      </TestQuery>
    </SafeArea>
  ) : null;
}

async function renderAuth(children = <Probe />) {
  await render(<AuthProvider>{children}</AuthProvider>);
}

function savedToken() {
  return mockStore.get('session-token');
}

beforeEach(async () => {
  mockStore.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockDeviceTimeZone = 'Asia/Seoul';
  config.DEMO_ENABLED = false;
  googleModule.googleSignInAvailable = true;
});

test('처음 로그인하면 가입 화면으로 가고, 14세 확인 뒤 가입해 세션을 저장하고 꾸미기로 간다', async () => {
  mocked.signInInteractively.mockResolvedValue('id-token-1');
  const calls = mockApi((method, path) => {
    if (path === '/auth/google') return [200, { status: 'signup-required' }];
    if (path === '/me') return [200, NEW_ME];
    return [200, { status: 'signed-in', token: 'session-1' }];
  });
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');

  await act(() => authRef.current!.signIn());
  expect(screen.getByTestId('status')).toHaveTextContent('needs-signup');
  expect(savedToken()).toBeUndefined();

  await act(() => authRef.current!.completeSignup());
  expect(screen.getByTestId('status')).toHaveTextContent('needs-avatar');
  expect(savedToken()).toBe('session-1');
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['/auth/google', { idToken: 'id-token-1' }],
    ['/auth/google/signup', { idToken: 'id-token-1', ageConfirmed: true }],
    ['/me', undefined],
  ]);
});

test('체험해 보기는 구글 없이 기기 시간대로 체험 계정 세션을 받아 저장하고 꾸미기로 간다', async () => {
  mockDeviceTimeZone = 'America/New_York';
  const calls = mockApi((method, path) =>
    path === '/demo/sessions'
      ? [200, { token: 'demo-1' }]
      : [200, { ...NEW_ME, demo: { expiresAt: '2026-11-26T03:00:00.000Z' } }],
  );
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');

  await act(() => authRef.current!.startDemo());
  expect(screen.getByTestId('status')).toHaveTextContent('needs-avatar');
  expect(savedToken()).toBe('demo-1');
  expect(mocked.signInInteractively).not.toHaveBeenCalled();
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['/demo/sessions', { timeZone: 'America/New_York' }],
    ['/me', undefined],
  ]);
});

test('막 가입한 회원은 시작할 때 꾸미기로 가고, 모습 다음에 이용 규칙 동의와 닉네임, 그다음 하루 시각을 기기 시간대와 저장하면 홈으로 간다', async () => {
  mockStore.set('session-token', 'session-1');
  const calls = mockApi((method) => (method === 'GET' ? [200, NEW_ME] : [204]));
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('needs-avatar');

  await act(() => authRef.current!.saveAvatar(DEFAULT_AVATARS.f));
  expect(screen.getByTestId('status')).toHaveTextContent('needs-nickname');
  expect(calls.at(-1)).toEqual({
    method: 'PUT',
    path: '/me/avatar',
    authorization: 'Bearer session-1',
    body: DEFAULT_AVATARS.f,
  });

  // 동의만으로는 다음 단계로 가지 않고 닉네임을 저장해야 간다
  await act(() => authRef.current!.agreeToRules());
  expect(screen.getByTestId('status')).toHaveTextContent('needs-nickname');
  await act(() => authRef.current!.saveNickname('별빛'));
  expect(screen.getByTestId('status')).toHaveTextContent('needs-day-start');
  expect(calls.slice(-2)).toEqual([
    {
      method: 'PUT',
      path: '/me/rules-agreement',
      authorization: 'Bearer session-1',
      body: { version: RULES_VERSION },
    },
    {
      method: 'PUT',
      path: '/me/nickname',
      authorization: 'Bearer session-1',
      body: { nickname: '별빛' },
    },
  ]);

  await act(() => authRef.current!.saveDaySettings(4));
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(authRef.current!.me).toEqual({
    ...ME,
    avatar: DEFAULT_AVATARS.f,
    dayStartHour: 4,
  });
  expect(calls.at(-1)).toEqual({
    method: 'PUT',
    path: '/me/day-settings',
    authorization: 'Bearer session-1',
    body: { dayStartHour: 4, timeZone: 'Asia/Seoul' },
  });
});

test('닉네임이 없는 회원은 시작할 때 닉네임 화면으로 가고, 지으면 하루 시각을 고른 회원은 홈으로 간다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi((method) =>
    method === 'GET'
      ? [200, { ...ME, nickname: null, rulesVersion: null }]
      : [204],
  );
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('needs-nickname');

  await act(() => authRef.current!.agreeToRules());
  await act(() => authRef.current!.saveNickname('달빛'));
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(authRef.current!.me).toEqual({ ...ME, nickname: '달빛' });
});

test('관리자가 닉네임을 지운 회원은 시작할 때 닉네임 화면으로 가고, 새로 지으면 지운 표시가 꺼진다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi((method) =>
    method === 'GET'
      ? [200, { ...ME, nickname: null, nicknameRemoved: true }]
      : [204],
  );
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('needs-nickname');

  await act(() => authRef.current!.saveNickname('달빛'));
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(authRef.current!.me).toEqual({ ...ME, nickname: '달빛' });
});

test('동의한 이용 규칙이 앱에 든 판과 다르면 시작할 때 닉네임 화면으로 간다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi(() => [200, { ...ME, rulesVersion: '2026-01-01' }]);
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('needs-nickname');
});

test('닉네임을 저장하지 못하면 상태와 내 정보를 그대로 둔다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi((method) =>
    method === 'GET'
      ? [200, { ...ME, nickname: null }]
      : [400, { error: 'banned-word' }],
  );
  await renderAuth();

  await expect(
    act(() => authRef.current!.saveNickname('운영자')),
  ).rejects.toMatchObject({ status: 400, code: 'banned-word' });
  expect(screen.getByTestId('status')).toHaveTextContent('needs-nickname');
  expect(authRef.current!.me?.nickname).toBeNull();
});

test('모습은 있고 하루 시각을 고르지 않은 회원은 시작할 때 하루 시각 화면으로 간다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi(() => [200, { ...ME, dayStartHour: null, timeZone: null }]);
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('needs-day-start');
});

test('설정에서 모습이나 닉네임을 바꾸면 다른 단계를 다시 묻지 않는다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi((method) => (method === 'GET' ? [200, ME] : [204]));
  await renderAuth();

  await act(() => authRef.current!.saveAvatar(DEFAULT_AVATARS.f));
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  await act(() => authRef.current!.saveNickname('달빛'));
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
});

test('펫 이름을 저장하면 서버에 보내고 내 정보의 그 펫 이름만 바꾼다', async () => {
  mockStore.set('session-token', 'session-1');
  const calls = mockApi((method) =>
    method === 'GET' ? [200, { ...ME, petNames: { dog: '콩떡' } }] : [204],
  );
  await renderAuth();

  await act(() => authRef.current!.savePetName('cat', '나비'));
  await act(() => authRef.current!.savePetName('rabbit', null));
  expect(calls.slice(-2)).toEqual([
    expect.objectContaining({
      method: 'PUT',
      path: '/me/pet-names/cat',
      body: { name: '나비' },
    }),
    expect.objectContaining({
      method: 'PUT',
      path: '/me/pet-names/rabbit',
      body: { name: null },
    }),
  ]);
  expect(authRef.current!.me?.petNames).toEqual({
    dog: '콩떡',
    cat: '나비',
    rabbit: null,
  });
});

test('핸들을 저장하면 서버에 보내고 내 정보의 핸들만 바꾸며, 저장하지 못하면 그대로 둔다', async () => {
  mockStore.set('session-token', 'session-1');
  let reply: [number, unknown?] = [204];
  const calls = mockApi((method) => (method === 'GET' ? [200, ME] : reply));
  await renderAuth();

  await act(() => authRef.current!.saveHandle('moonlight'));
  expect(calls.at(-1)).toEqual(
    expect.objectContaining({
      method: 'PUT',
      path: '/me/handle',
      body: { handle: 'moonlight' },
    }),
  );
  expect(authRef.current!.me).toEqual({ ...ME, handle: 'moonlight' });
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');

  reply = [409, { error: 'handle-taken' }];
  await expect(
    act(() => authRef.current!.saveHandle('sunlight')),
  ).rejects.toMatchObject({ status: 409, code: 'handle-taken' });
  expect(authRef.current!.me?.handle).toBe('moonlight');
});

test('기기 시간대가 저장한 것과 다르면 시작할 때 고른 하루 시각과 함께 서버에 알린다', async () => {
  mockStore.set('session-token', 'session-1');
  mockDeviceTimeZone = 'America/New_York';
  const calls = mockApi((method) =>
    method === 'GET' ? [200, { ...ME, dayStartHour: 3 }] : [204],
  );
  await renderAuth();

  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(calls.map(({ method, path, body }) => [method, path, body])).toEqual([
    ['GET', '/me', undefined],
    [
      'PUT',
      '/me/day-settings',
      { dayStartHour: 3, timeZone: 'America/New_York' },
    ],
  ]);
  expect(authRef.current!.me).toMatchObject({
    dayStartHour: 3,
    timeZone: 'America/New_York',
  });
});

test('기기 시간대를 알리지 못해도 그대로 들어가고 저장한 시간대를 둔다', async () => {
  mockStore.set('session-token', 'session-1');
  mockDeviceTimeZone = 'America/New_York';
  mockApi((method) => (method === 'GET' ? [200, ME] : [500]));
  await renderAuth();

  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(authRef.current!.me).toMatchObject({ timeZone: 'Asia/Seoul' });
});

test('하루 시각을 고르지 않은 회원은 기기 시간대를 따로 알리지 않는다', async () => {
  mockStore.set('session-token', 'session-1');
  mockDeviceTimeZone = 'America/New_York';
  const calls = mockApi(() => [200, NEW_ME]);
  await renderAuth();

  expect(screen.getByTestId('status')).toHaveTextContent('needs-avatar');
  expect(calls).toHaveLength(1);
});

test('시작할 때 서버에 닿지 못하면 홈에서 다시 불러오기를 보이고, 다시 불러오면 내 정보와 오늘 할 일을 받는다', async () => {
  mockStore.set('session-token', 'session-1');
  globalThis.fetch = jest
    .fn()
    .mockRejectedValue(new TypeError('Network request failed'));
  await renderAuth(
    <>
      <Probe />
      <SignedInHome />
    </>,
  );
  expect(
    await screen.findByText('인터넷 연결을 확인하고 다시 해 주세요.'),
  ).toBeOnTheScreen();

  const calls = mockApi((method, path) =>
    path === '/me' ? [200, ME] : [200, TODAY],
  );
  await fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' }));
  expect(
    await screen.findByRole('checkbox', { name: '물 마시기' }),
  ).toBeOnTheScreen();
  expect(authRef.current!.me).toEqual(ME);
  expect(calls.map(({ path }) => path)).toEqual(['/me', '/todos']);
});

test('회원이면 바로 로그인하고, 구글 창을 닫으면 그대로다', async () => {
  mockApi((method, path) =>
    path === '/me'
      ? [200, ME]
      : [200, { status: 'signed-in', token: 'session-1' }],
  );
  await renderAuth();

  mocked.signInInteractively.mockResolvedValueOnce(null);
  await act(() => authRef.current!.signIn());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(globalThis.fetch).not.toHaveBeenCalled();

  mocked.signInInteractively.mockResolvedValueOnce('id-token-1');
  await act(() => authRef.current!.signIn());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(savedToken()).toBe('session-1');
});

test('가입 확인이 늦어 구글 토큰이 끝났으면 로그인 화면으로 돌아가 안내한다', async () => {
  mocked.signInInteractively.mockResolvedValue('id-token-1');
  mockApi((method, path) =>
    path === '/auth/google'
      ? [200, { status: 'signup-required' }]
      : [401, { error: 'invalid-token' }],
  );
  await renderAuth();
  await act(() => authRef.current!.signIn());
  await act(() => authRef.current!.completeSignup());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(
    '가입 확인이 늦어져서 다시 로그인해야 해요.',
  );
  expect(mocked.signOutOfGoogle).toHaveBeenCalled();
});

test('저장한 세션이 끝났으면 구글로 조용히 다시 로그인해 같은 요청을 한 번 더 보낸다', async () => {
  mockStore.set('session-token', 'old');
  mocked.signInSilently.mockResolvedValue('id-token-2');
  const calls = mockApi((method, path) => {
    if (path === '/auth/google') {
      return [200, { status: 'signed-in', token: 'new' }];
    }
    const authorization = calls.at(-1)?.authorization;
    if (authorization !== 'Bearer new') {
      return [401, { error: 'unauthenticated' }];
    }
    return path === '/me' ? [200, ME] : [200, TODAY];
  });
  await renderAuth(<SignedInHome />);

  expect(
    await screen.findByRole('checkbox', { name: '물 마시기' }),
  ).toBeOnTheScreen();
  expect(savedToken()).toBe('new');
  expect(
    calls.map(({ method, path, authorization }) => [
      method,
      path,
      authorization,
    ]),
  ).toEqual([
    ['GET', '/me', 'Bearer old'],
    ['POST', '/auth/google', undefined],
    ['GET', '/me', 'Bearer new'],
    ['GET', '/todos', 'Bearer new'],
  ]);
});

test('조용한 재로그인도 안 되면 기기의 세션을 지우고 로그인 화면으로 보낸다', async () => {
  mockStore.set('session-token', 'old');
  mocked.signInSilently.mockResolvedValue(null);
  mockApi(() => [401, { error: 'unauthenticated' }]);
  await renderAuth();

  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(
    '로그인이 끝났어요. 다시 로그인해 주세요.',
  );
  expect(savedToken()).toBeUndefined();
});

test('웹 체험판에서 체험 마을이 지워져 세션이 끝나면 새 마을을 만들라고 안내한다', async () => {
  config.DEMO_ENABLED = true;
  googleModule.googleSignInAvailable = false;
  mockStore.set('session-token', 'demo');
  mocked.signInSilently.mockResolvedValue(null);
  mockApi(() => [401, { error: 'unauthenticated' }]);
  await renderAuth();

  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(
    '체험 마을이 지워졌어요. 「체험해 보기」로 새 마을을 만들어 보세요.',
  );
});

test('로그아웃하면 서버 세션을 끝내고 기기 토큰과 구글 로그인을 지운다', async () => {
  mockStore.set('session-token', 'session-1');
  const calls = mockApi((method) => (method === 'GET' ? [200, ME] : [204]));
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');

  await act(() => authRef.current!.signOut());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(authRef.current!.me).toBeNull();
  expect(savedToken()).toBeUndefined();
  expect(calls.slice(1)).toEqual([
    expect.objectContaining({
      method: 'POST',
      path: '/auth/logout',
      authorization: 'Bearer session-1',
    }),
  ]);
  expect(mocked.signOutOfGoogle).toHaveBeenCalled();
});

test('로그아웃하는 동안 앞서 보낸 요청이 401을 받으면 다시 로그인하지 않고 세션이 끝났다고 알리지 않는다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi((method) => (method === 'GET' ? [200, ME] : [204]));
  await renderAuth();
  // 로그아웃 전에 보내 서버가 세션을 지운 뒤에 답한 요청
  let answer!: () => void;
  const late = authRef.current!.withSession(
    () =>
      new Promise((_, reject) => {
        answer = () => reject(new ApiError(401, 'unauthenticated'));
      }),
  );

  await act(() => authRef.current!.signOut());
  answer();
  await expect(late).rejects.toMatchObject({ status: 401 });
  expect(mocked.signInSilently).not.toHaveBeenCalled();
  expect(savedToken()).toBeUndefined();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent('');
});

test('로그아웃하기 전에 보낸 내 정보 요청이 로그아웃 뒤에 성공해도 그 응답을 버리고 로그아웃 상태로 남는다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi((method) => (method === 'GET' ? [200, ME] : [204]));
  await renderAuth();
  const answered = globalThis.fetch;
  // 정지 화면이 앱이 앞으로 올 때 다시 받는 내 정보처럼, 로그아웃 전에 보내 로그아웃 뒤에 답한다
  let answer!: () => void;
  globalThis.fetch = jest.fn((url: string, init: RequestInit = {}) =>
    (init.method ?? 'GET') === 'GET' && new URL(url).pathname === '/me'
      ? new Promise<Response>((resolve) => {
          answer = () => resolve(answered(url, init));
        })
      : answered(url, init),
  ) as typeof fetch;
  const reloaded = authRef.current!.reloadMe();

  await act(() => authRef.current!.signOut());
  answer();
  await expect(reloaded).rejects.toMatchObject({ status: 401 });
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(authRef.current!.me).toBeNull();
});

test('조용히 다시 로그인하는 동안 로그아웃하면 받은 세션을 저장하지 않고 서버에서도 끝낸다', async () => {
  mockStore.set('session-token', 'session-1');
  let signedIn!: (idToken: string) => void;
  mocked.signInSilently.mockReturnValue(
    new Promise((resolve) => (signedIn = resolve)),
  );
  const calls = mockApi((method, path) => {
    if (path === '/auth/google')
      return [200, { status: 'signed-in', token: 'new' }];
    return method === 'GET' ? [200, ME] : [204];
  });
  await renderAuth();
  const refreshed = authRef.current!.withSession(() =>
    Promise.reject(new ApiError(401, 'unauthenticated')),
  );
  await waitFor(() => expect(mocked.signInSilently).toHaveBeenCalled());

  await act(() => authRef.current!.signOut());
  signedIn('id-token-2');
  await expect(refreshed).rejects.toMatchObject({ status: 401 });
  expect(savedToken()).toBeUndefined();
  expect(
    calls
      .slice(1)
      .map(({ method, path, authorization }) => [method, path, authorization]),
  ).toEqual([
    ['POST', '/auth/logout', 'Bearer session-1'],
    ['POST', '/auth/google', undefined],
    ['POST', '/auth/logout', 'Bearer new'],
  ]);
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent('');
});

test('서버가 응답하지 않아도 기기에서는 로그아웃한다', async () => {
  mockStore.set('session-token', 'session-1');
  globalThis.fetch = jest
    .fn()
    .mockRejectedValue(new TypeError('Network request failed'));
  await renderAuth();

  await act(() => authRef.current!.signOut());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(savedToken()).toBeUndefined();
});

test('계정을 지우면 서버 회원을 지운 뒤 기기 토큰과 그 회원이 마지막으로 본 별 수를 지우고 구글 앱 연결을 끊는다', async () => {
  mockStore.set('session-token', 'session-1');
  await AsyncStorage.multiSet([
    ['seen-stars:7', '12'],
    ['seen-stars:8', '3'],
  ]);
  const calls = mockApi((method) => (method === 'GET' ? [200, ME] : [204]));
  await renderAuth();

  await act(() => authRef.current!.deleteAccount());
  expect(calls.slice(1)).toEqual([
    expect.objectContaining({
      method: 'DELETE',
      path: '/me',
      authorization: 'Bearer session-1',
    }),
  ]);
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(savedToken()).toBeUndefined();
  // 같은 기기의 다른 회원 값은 남는다
  expect(await AsyncStorage.getItem('seen-stars:7')).toBeNull();
  expect(await AsyncStorage.getItem('seen-stars:8')).toBe('3');
  expect(mocked.revokeGoogleAccess).toHaveBeenCalled();
});

test('계정 삭제가 실패하면 로그인 상태와 토큰, 마지막으로 본 별 수를 그대로 둔다', async () => {
  mockStore.set('session-token', 'session-1');
  await AsyncStorage.setItem('seen-stars:7', '12');
  mockApi((method) => (method === 'GET' ? [200, ME] : [500]));
  await renderAuth();

  await act(async () => {
    await expect(authRef.current!.deleteAccount()).rejects.toMatchObject({
      status: 500,
    });
  });
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(savedToken()).toBe('session-1');
  expect(await AsyncStorage.getItem('seen-stars:7')).toBe('12');
  expect(mocked.revokeGoogleAccess).not.toHaveBeenCalled();
});

// 관리자가 정지한 회원
const SUSPENDED_ME = {
  ...ME,
  suspension: { endsAt: '2026-12-18T08:38:00.000Z', reason: 'harassment' },
};
// 다시 가입을 막는 끝. 올해가 아니라 안내에 해가 붙는다
const BLOCKED_UNTIL = new Date(2099, 10, 18, 17, 41).toISOString();
const BLOCKED_NOTICE =
  '이 구글 계정은 2099년 11월 18일 오후 5시 41분부터 다시 가입할 수 있어요. 궁금한 점은 메일(hello@starlitdays.com)로 보내 주세요.';

test('정지 중인 회원은 시작할 때 모습이 없어도 정지 상태가 되고, 기기 시간대가 달라도 알리지 않는다', async () => {
  mockStore.set('session-token', 'session-1');
  mockDeviceTimeZone = 'America/New_York';
  const calls = mockApi(() => [200, { ...SUSPENDED_ME, avatar: null }]);
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('suspended');
  expect(calls.map(({ path }) => path)).toEqual(['/me']);
});

test('api가 정지 중이라고 답하면 내 정보를 한 번만 다시 받아 정지 상태가 된다', async () => {
  mockStore.set('session-token', 'session-1');
  let suspended = false;
  const calls = mockApi((method, path) => {
    if (path === '/me') return [200, suspended ? SUSPENDED_ME : ME];
    return [403, { error: 'suspended' }];
  });
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');

  suspended = true;
  const results = await act(() =>
    Promise.allSettled(
      ['/me/room', '/me/blocks'].map((path) =>
        authRef.current!.withSession((token) =>
          request('GET', path, { token }),
        ),
      ),
    ),
  );
  expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
  await waitFor(() =>
    expect(screen.getByTestId('status')).toHaveTextContent('suspended'),
  );
  expect(calls.filter(({ path }) => path === '/me')).toHaveLength(2);
  expect(savedToken()).toBe('session-1');
});

test('지운 계정으로 로그인하면 구글 로그인을 끊고 다시 가입할 수 있는 때를 안내한다', async () => {
  mocked.signInInteractively.mockResolvedValue('id-token-1');
  const calls = mockApi(() => [
    200,
    { status: 'signup-blocked', until: BLOCKED_UNTIL },
  ]);
  await renderAuth();
  await act(() => authRef.current!.signIn());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(BLOCKED_NOTICE);
  expect(mocked.signOutOfGoogle).toHaveBeenCalled();
  expect(savedToken()).toBeUndefined();
  expect(calls.map(({ path }) => path)).toEqual(['/auth/google']);
});

test('관리자가 계정을 지워 조용한 재로그인이 막히면 그 안내와 함께 로그인 화면으로 보낸다', async () => {
  mockStore.set('session-token', 'old');
  mocked.signInSilently.mockResolvedValue('id-token-2');
  mockApi((method, path) =>
    path === '/auth/google'
      ? [200, { status: 'signup-blocked', until: BLOCKED_UNTIL }]
      : [401, { error: 'unauthenticated' }],
  );
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(BLOCKED_NOTICE);
  expect(mocked.signOutOfGoogle).toHaveBeenCalled();
  expect(savedToken()).toBeUndefined();
});

test('가입 요청이 다시 가입 막기로 거절되면 로그인 화면으로 돌아가 날 없이 안내한다', async () => {
  mocked.signInInteractively.mockResolvedValue('id-token-1');
  mockApi((method, path) =>
    path === '/auth/google'
      ? [200, { status: 'signup-required' }]
      : [403, { error: 'signup-blocked', until: BLOCKED_UNTIL }],
  );
  await renderAuth();
  await act(() => authRef.current!.signIn());
  await act(() => authRef.current!.completeSignup());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(
    '이 구글 계정은 아직 다시 가입할 수 없어요. 궁금한 점은 메일(hello@starlitdays.com)로 보내 주세요.',
  );
  expect(mocked.signOutOfGoogle).toHaveBeenCalled();
  expect(savedToken()).toBeUndefined();
});
