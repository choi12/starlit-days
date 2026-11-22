// 루트 레이아웃이 로그인 상태를 읽는 동안 처음 연 주소(웹 깊은 주소, 앱 링크)를 잃지 않고, 그렇게 연 화면에서 돌아가면 탭으로 가는지 확인하는 테스트
import { router, Slot } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import RootLayout, { unstable_settings } from '../src/app/_layout';
import { Text } from '../src/ui/text';

// 로그인 상태는 테스트가 바꾸는 작은 저장소로 바꿔 끼운다. 상태가 바뀌면 루트 레이아웃이 다시 그린다
jest.mock('../src/auth/auth-context', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  const mockListeners = new Set<() => void>();
  let mockStatus = 'loading';
  return {
    AuthProvider: ({ children }: { children: ReactNode }) => children,
    useAuth: () => ({
      status: useSyncExternalStore(
        (listener: () => void) => {
          mockListeners.add(listener);
          return () => mockListeners.delete(listener);
        },
        () => mockStatus,
      ),
    }),
    mockSetStatus: (next: string) => {
      mockStatus = next;
      mockListeners.forEach((listener) => listener());
    },
  };
});

// 할 일·친구 소식 Context는 api를 부르므로 그대로 넘긴다
jest.mock('../src/todos/todo-day-context', () => ({
  TodoDayProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('../src/friends/friend-news-context', () => ({
  FriendNewsProvider: ({ children }: { children: ReactNode }) => children,
}));

const { mockSetStatus } = jest.requireMock('../src/auth/auth-context') as {
  mockSetStatus: (status: string) => void;
};

// 루트 스택이 이름으로 가리키는 화면을 모두 글자 하나로 바꿔 끼운다
const screenNames = [
  'todos/new',
  'todos/[id]',
  'rules',
  'items',
  'news',
  'visit/[slot]',
  'guestbook/index',
  'guestbook/[slot]',
  'rooms/[key]/index',
  'rooms/[key]/guestbook',
  'blocks',
  'handle',
  'avatar',
  'nickname',
  'day-start',
  'sign-up',
  'suspended',
  'sign-in',
];

async function renderApp(initialUrl: string) {
  await renderRouter(
    {
      _layout: { default: RootLayout, unstable_settings },
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/index': () => <Text>내 방 화면</Text>,
      '(tabs)/todos': () => <Text>할 일 화면</Text>,
      '(tabs)/settings': () => <Text>settings 화면</Text>,
      ...Object.fromEntries(
        screenNames.map((name) => [name, () => <Text>{`${name} 화면`}</Text>]),
      ),
    },
    { initialUrl },
  );
}

beforeEach(() => {
  mockSetStatus('loading');
});

test('로그인 상태를 읽는 동안 설정 탭 주소로 열었으면, 로그인돼 있을 때 그 탭이 열린다', async () => {
  await renderApp('/settings');

  await act(async () => mockSetStatus('signed-in'));

  expect(await screen.findByText('settings 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/settings');
});

test('로그인 상태를 읽는 동안 방 열쇠 주소로 열었으면, 로그인돼 있을 때 그 방이 열린다', async () => {
  await renderApp('/rooms/AAAAAAAAAAAAAAAA');

  await act(async () => mockSetStatus('signed-in'));

  expect(await screen.findByText('rooms/[key]/index 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/rooms/AAAAAAAAAAAAAAAA');
});

test('깊은 주소로 연 화면에서 돌아가면 첫 탭(내 방)으로 간다', async () => {
  await renderApp('/rules');
  await act(async () => mockSetStatus('signed-in'));
  expect(await screen.findByText('rules 화면')).toBeOnTheScreen();

  expect(router.canGoBack()).toBe(true);
  await act(async () => router.back());

  expect(await screen.findByText('내 방 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
});

test('캐릭터를 아직 만들지 않았으면 깊은 주소로 열어도 꾸미기 화면이 열린다', async () => {
  await renderApp('/settings');

  await act(async () => mockSetStatus('needs-avatar'));

  expect(await screen.findByText('avatar 화면')).toBeOnTheScreen();
  expect(screen.queryByText('settings 화면')).toBeNull();
});

test('로그인하지 않았으면 처음 연 주소와 상관없이 로그인 화면이 열린다', async () => {
  await renderApp('/settings');

  await act(async () => mockSetStatus('signed-out'));

  expect(await screen.findByText('sign-in 화면')).toBeOnTheScreen();
  expect(screen.queryByText('settings 화면')).toBeNull();
});
