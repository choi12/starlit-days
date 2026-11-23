// 하단 탭이 「내 방」·「이웃」·「할 일」·「친구」·「설정」 순서로 보이고 내 방에서 시작하며, 누르면 그 화면으로 바뀌고,
// 가운데 할 일 탭에 오늘 남은 할 일 수를, 본 적 없는 친구 소식이 있으면 「친구」 탭 아이콘에 점을 띄우는지 확인하는 테스트
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Platform } from 'react-native';
import type { TodoDay } from '@starlit-days/shared';

import TabsLayout from '../src/app/(tabs)/_layout';
import { Text } from '../src/ui/text';
import { TestQuery } from '../test-support/query';

// 친구 소식은 테스트가 정한다(처음에는 없음)
let mockFriendNews = false;
jest.mock('../src/friends/friend-news-context', () => ({
  useFriendNews: () => [mockFriendNews, jest.fn()],
}));
// 오늘 목록은 테스트가 정한다. null이면 받지 못한다
let mockToday: TodoDay | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: 'signed-in',
    me: { id: 7 },
    withSession: (call: (token: string) => Promise<unknown>) => call('token'),
  }),
}));
jest.mock('../src/todos/api', () => ({
  fetchTodoDay: () =>
    mockToday ? Promise.resolve(mockToday) : Promise.reject(new Error('off')),
}));

const todo = (id: number, done: boolean) => ({
  id,
  title: `할 일 ${id}`,
  date: '2026-11-21',
  weekdays: null,
  item: null,
  done,
  sameDay: done,
  star: done,
});

beforeEach(async () => {
  // 튜토리얼은 본 회원이다(안내하는 동안은 탭 화면을 화면 읽기 프로그램에서 감춘다)
  await AsyncStorage.setItem('tutorial-done:7', '1');
  mockFriendNews = false;
  mockToday = {
    today: '2026-11-21',
    date: '2026-11-21',
    todos: [todo(1, false), todo(2, true), todo(3, false)],
    overdue: [],
  };
});

// 탭 묶음 레이아웃만 보려고 다섯 화면은 글자 하나로 바꿔 끼운다
async function renderTabs() {
  await renderRouter({
    '(tabs)/_layout': () => (
      <TestQuery>
        <TabsLayout />
      </TestQuery>
    ),
    '(tabs)/index': () => <Text>방 화면</Text>,
    '(tabs)/neighbors': () => <Text>이웃 화면</Text>,
    '(tabs)/todos': () => <Text>할 일 화면</Text>,
    '(tabs)/friends': () => <Text>친구 화면</Text>,
    '(tabs)/settings': () => <Text>설정 화면</Text>,
  });
}

// 테스트는 iOS로 돈다. iOS 탭 버튼은 button 역할이고 이름에 위치를 한국어로 담는다
const tab = (name: string | RegExp) => screen.getByRole('button', { name });

test('테스트는 iOS 탭 버튼으로 확인한다', () => {
  expect(Platform.OS).toBe('ios');
});

test('첫 화면은 「내 방」이고 탭은 「내 방」·「이웃」·「할 일」·「친구」·「설정」 순서다', async () => {
  await renderTabs();

  expect(screen.getByText('방 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
  // 오늘 목록을 받으면 가운데 할 일 탭 이름에 남은 수가 붙는다
  expect(
    await screen.findByRole('button', {
      name: '할 일, 남은 할 일 2개, 탭, 5개 중 3번째',
    }),
  ).toBeOnTheScreen();
  expect(
    screen
      .getAllByRole('button', { name: /, 탭, / })
      .map((button) => button.props.accessibilityLabel),
  ).toEqual([
    '내 방, 탭, 5개 중 1번째',
    '이웃, 탭, 5개 중 2번째',
    '할 일, 남은 할 일 2개, 탭, 5개 중 3번째',
    '친구, 탭, 5개 중 4번째',
    '설정, 탭, 5개 중 5번째',
  ]);
  expect(tab('내 방, 탭, 5개 중 1번째')).toBeSelected();
  expect(tab('이웃, 탭, 5개 중 2번째')).not.toBeSelected();
  expect(screen.getByTestId('todos-badge')).toHaveTextContent('2');
});

test('탭을 누르면 그 화면이 제 주소로 열린다', async () => {
  await renderTabs();

  for (const [label, text, path] of [
    [/^이웃, 탭/, '이웃 화면', '/neighbors'],
    [/^할 일, /, '할 일 화면', '/todos'],
    [/^친구, 탭/, '친구 화면', '/friends'],
    [/^설정, 탭/, '설정 화면', '/settings'],
    [/^내 방, 탭/, '방 화면', '/'],
  ] as const) {
    await fireEvent.press(tab(label));
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen).toHavePathname(path);
    expect(tab(label)).toBeSelected();
  }
});

test('오늘 목록을 받지 못했거나 다 끝냈으면 배지를 숨긴다', async () => {
  mockToday = null;
  await renderTabs();
  expect(tab('할 일, 탭, 5개 중 3번째')).toBeOnTheScreen();
  expect(screen.queryByTestId('todos-badge')).toBeNull();
  await screen.unmount();

  mockToday = {
    today: '2026-11-21',
    date: '2026-11-21',
    todos: [todo(1, true)],
    overdue: [],
  };
  await renderTabs();
  await screen.findByRole('button', { name: '할 일, 탭, 5개 중 3번째' });
  expect(screen.queryByTestId('todos-badge')).toBeNull();
});

test('본 적 없는 친구 소식이 있으면 「친구」 탭 아이콘에 빨간 점을 겹치고 이름에 붙여 읽힌다', async () => {
  await renderTabs();
  expect(screen.queryByTestId('friends-tab-dot')).toBeNull();
  await screen.unmount();

  mockFriendNews = true;
  await renderTabs();
  expect(screen.getByTestId('friends-tab-dot')).toBeOnTheScreen();
  expect(tab('친구, 새 친구 소식 있음, 탭, 5개 중 4번째')).toBeOnTheScreen();
});
