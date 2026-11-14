// 로그인 상태 흐름(가입, 세션이 끝났을 때 조용한 재로그인, 로그아웃, 계정 삭제)을 가짜 구글·가짜 api로 확인하는 테스트
import { act, render, screen } from '@testing-library/react-native';
import { createRef, useImperativeHandle } from 'react';
import { Text } from 'react-native';

import HomeScreen from '../src/app/index';
import { fetchMe } from '../src/auth/api';
import { AuthProvider, useAuth } from '../src/auth/auth-context';
import * as google from '../src/auth/google';
import { mockApi } from '../test-support/mock-api';

jest.mock('../src/auth/google', () => ({
  googleSignInAvailable: true,
  signInInteractively: jest.fn(),
  signInSilently: jest.fn(),
  signOutOfGoogle: jest.fn(),
  revokeGoogleAccess: jest.fn(),
  googleErrorMessage: () => null,
  GoogleButton: () => null,
}));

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

const mocked = jest.mocked(google);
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
  return useAuth().status === 'signed-in' ? <HomeScreen /> : null;
}

async function renderAuth(children = <Probe />) {
  await render(<AuthProvider>{children}</AuthProvider>);
}

function savedToken() {
  return mockStore.get('session-token');
}

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
});

test('처음 로그인하면 가입 화면으로 가고, 14세 확인 뒤 가입해 세션을 저장한다', async () => {
  mocked.signInInteractively.mockResolvedValue('id-token-1');
  const calls = mockApi((method, path) =>
    path === '/auth/google'
      ? [200, { status: 'signup-required' }]
      : [200, { status: 'signed-in', token: 'session-1' }],
  );
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');

  await act(() => authRef.current!.signIn());
  expect(screen.getByTestId('status')).toHaveTextContent('needs-signup');
  expect(savedToken()).toBeUndefined();

  await act(() => authRef.current!.completeSignup());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(savedToken()).toBe('session-1');
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['/auth/google', { idToken: 'id-token-1' }],
    ['/auth/google/signup', { idToken: 'id-token-1', ageConfirmed: true }],
  ]);
});

test('회원이면 바로 로그인하고, 구글 창을 닫으면 그대로다', async () => {
  mockApi(() => [200, { status: 'signed-in', token: 'session-1' }]);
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
    return authorization === 'Bearer new'
      ? [200, { id: 7, createdAt: '2026-11-15T03:00:00.000Z' }]
      : [401, { error: 'unauthenticated' }];
  });
  await renderAuth(<SignedInHome />);

  expect(
    await screen.findByText('2026년 11월 15일에 가입했어요.'),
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
  ]);
});

test('조용한 재로그인도 안 되면 기기의 세션을 지우고 로그인 화면으로 보낸다', async () => {
  mockStore.set('session-token', 'old');
  mocked.signInSilently.mockResolvedValue(null);
  mockApi(() => [401, { error: 'unauthenticated' }]);
  await renderAuth();
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');

  await act(async () => {
    await expect(authRef.current!.withSession(fetchMe)).rejects.toMatchObject({
      status: 401,
    });
  });
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(screen.getByTestId('notice')).toHaveTextContent(
    '로그인이 끝났어요. 다시 로그인해 주세요.',
  );
  expect(savedToken()).toBeUndefined();
});

test('로그아웃하면 서버 세션을 끝내고 기기 토큰과 구글 로그인을 지운다', async () => {
  mockStore.set('session-token', 'session-1');
  const calls = mockApi(() => [204]);
  await renderAuth();

  await act(() => authRef.current!.signOut());
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(savedToken()).toBeUndefined();
  expect(calls).toEqual([
    expect.objectContaining({
      method: 'POST',
      path: '/auth/logout',
      authorization: 'Bearer session-1',
    }),
  ]);
  expect(mocked.signOutOfGoogle).toHaveBeenCalled();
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

test('계정을 지우면 서버 회원을 지운 뒤 기기 토큰을 지우고 구글 앱 연결을 끊는다', async () => {
  mockStore.set('session-token', 'session-1');
  const calls = mockApi(() => [204]);
  await renderAuth();

  await act(() => authRef.current!.deleteAccount());
  expect(calls).toEqual([
    expect.objectContaining({
      method: 'DELETE',
      path: '/me',
      authorization: 'Bearer session-1',
    }),
  ]);
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out');
  expect(savedToken()).toBeUndefined();
  expect(mocked.revokeGoogleAccess).toHaveBeenCalled();
});

test('계정 삭제가 실패하면 로그인 상태와 토큰을 그대로 둔다', async () => {
  mockStore.set('session-token', 'session-1');
  mockApi(() => [500]);
  await renderAuth();

  await act(async () => {
    await expect(authRef.current!.deleteAccount()).rejects.toMatchObject({
      status: 500,
    });
  });
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in');
  expect(savedToken()).toBe('session-1');
  expect(mocked.revokeGoogleAccess).not.toHaveBeenCalled();
});
