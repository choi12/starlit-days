// 할 일 만들기·고치기 화면이 받아 둔 목록을 같이 쓰는지(처음 연 할 일 붙잡기, 다른 날 목록에서도 찾기, 없으면 할 일 탭으로)를 확인하는 테스트
import { act, render, screen } from '@testing-library/react-native';
import type { QueryClient } from '@tanstack/react-query';
import type { TodoDay } from '@starlit-days/shared';

import EditTodoScreen from '../src/app/todos/[id]';
import NewTodoScreen from '../src/app/todos/new';
import { todoKeys } from '../src/todos/queries';
import { TestQuery, testQueryClient } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({ status: 'signed-in', withSession: jest.fn() }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
let mockId = '1';
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    router: {
      canGoBack: () => true,
      back: jest.fn(),
    },
    useLocalSearchParams: () => ({ id: mockId }),
    Redirect: ({ href }: { href: string }) => <Text>{`이동 ${href}`}</Text>,
  };
});

const DAY: TodoDay = {
  today: '2026-11-18',
  date: '2026-11-18',
  todos: [
    {
      id: 1,
      title: '물 마시기',
      date: '2026-11-18',
      weekdays: null,
      item: null,
      done: false,
      sameDay: false,
      star: false,
    },
  ],
  overdue: [
    {
      id: 3,
      title: '택배 보내기',
      date: '2026-11-16',
      weekdays: null,
      item: null,
      done: false,
      sameDay: false,
      star: false,
    },
  ],
};

// 할 일 탭이 오늘 목록을 받아 둔 캐시
function seeded(): QueryClient {
  const client = testQueryClient();
  client.setQueryData(todoKeys.day(null), DAY);
  return client;
}

async function renderWith(screenElement: React.ReactNode, client = seeded()) {
  await render(
    <SafeArea>
      <TestQuery client={client}>{screenElement}</TestQuery>
    </SafeArea>,
  );
  return client;
}

beforeEach(() => {
  mockId = '1';
});

test('목록이나 지난 할 일에 있는 할 일을 고치고, 목록이 바뀌어도 처음 연 할 일을 둔다', async () => {
  mockId = '3';
  const client = await renderWith(<EditTodoScreen />);
  expect(screen.getByLabelText('할 일')).toHaveDisplayValue('택배 보내기');

  // 지우고 돌아가는 동안 할 일 탭이 그 할 일 없는 목록을 받는다
  await act(() =>
    client.setQueryData(todoKeys.day(null), { ...DAY, overdue: [] }),
  );
  expect(screen.getByLabelText('할 일')).toHaveDisplayValue('택배 보내기');
  expect(screen.queryByText('이동 /todos')).toBeNull();
});

test('날짜 줄에서 고른 다른 날의 목록에 있는 할 일도 고친다', async () => {
  mockId = '5';
  const client = testQueryClient();
  client.setQueryData(todoKeys.day('2026-11-20'), {
    ...DAY,
    date: '2026-11-20',
    todos: [{ ...DAY.todos[0], id: 5, title: '편지 쓰기', date: '2026-11-20' }],
    overdue: [],
  });
  await renderWith(<EditTodoScreen />, client);
  expect(screen.getByLabelText('할 일')).toHaveDisplayValue('편지 쓰기');
});

test('받은 목록에 없는 할 일이면 할 일 탭으로 보낸다', async () => {
  mockId = '99';
  await renderWith(<EditTodoScreen />);
  expect(screen.getByText('이동 /todos')).toBeOnTheScreen();
});

test('새 할 일은 받은 목록의 오늘로 열고, 목록이 없으면 할 일 탭으로 보낸다', async () => {
  await renderWith(<NewTodoScreen />);
  expect(screen.getByRole('radio', { name: '11월 18일 수요일' })).toBeChecked();

  await renderWith(<NewTodoScreen />, testQueryClient());
  expect(screen.getByText('이동 /todos')).toBeOnTheScreen();
});
