// 홈이 받은 목록을 만들기·고치기 화면이 같이 쓰는지(로그아웃하면 비우기, 처음 연 할 일 붙잡기, 없으면 홈으로)를 확인하는 테스트
import { act, render, screen } from '@testing-library/react-native';
import { createRef, useImperativeHandle } from 'react';
import type { TodoDay } from '@starlit-days/shared';

import EditTodoScreen from '../src/app/todos/[id]';
import NewTodoScreen from '../src/app/todos/new';
import { TodoDayProvider, useTodoDay } from '../src/todos/todo-day-context';
import { SafeArea } from '../test-support/safe-area';

let mockStatus = 'signed-in';
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({ status: mockStatus, withSession: jest.fn() }),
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

// 테스트가 공유 목록을 직접 바꾼다
const dayRef = createRef<ReturnType<typeof useTodoDay>>();
function Probe() {
  const state = useTodoDay();
  useImperativeHandle(dayRef, () => state);
  return null;
}

async function renderWith(screenElement: React.ReactNode) {
  const tree = (children: React.ReactNode) => (
    <SafeArea>
      <TodoDayProvider>
        <Probe />
        {children}
      </TodoDayProvider>
    </SafeArea>
  );
  const result = await render(tree(null));
  await act(() => dayRef.current![1](DAY));
  await result.rerender(tree(screenElement));
  return {
    rerender: (children: React.ReactNode) => result.rerender(tree(children)),
  };
}

beforeEach(() => {
  mockStatus = 'signed-in';
  mockId = '1';
});

test('목록이나 지난 할 일에 있는 할 일을 고치고, 목록이 바뀌어도 처음 연 할 일을 둔다', async () => {
  mockId = '3';
  await renderWith(<EditTodoScreen />);
  expect(screen.getByLabelText('할 일')).toHaveDisplayValue('택배 보내기');

  // 지우고 돌아가는 동안 홈이 그 할 일 없는 목록을 받는다
  await act(() => dayRef.current![1]({ ...DAY, overdue: [] }));
  expect(screen.getByLabelText('할 일')).toHaveDisplayValue('택배 보내기');
  expect(screen.queryByText('이동 /todos')).toBeNull();
});

test('받은 목록에 없는 할 일이면 홈으로 보낸다', async () => {
  mockId = '99';
  await renderWith(<EditTodoScreen />);
  expect(screen.getByText('이동 /todos')).toBeOnTheScreen();
});

test('새 할 일은 받은 목록의 오늘로 열고, 목록이 없으면 홈으로 보낸다', async () => {
  await renderWith(<NewTodoScreen />);
  expect(screen.getByRole('radio', { name: '11월 18일 수요일' })).toBeChecked();

  await render(
    <SafeArea>
      <TodoDayProvider>
        <NewTodoScreen />
      </TodoDayProvider>
    </SafeArea>,
  );
  expect(screen.getByText('이동 /todos')).toBeOnTheScreen();
});

test('로그아웃하면 받은 목록을 비운다', async () => {
  const { rerender } = await renderWith(null);
  expect(dayRef.current![0]).toEqual(DAY);

  mockStatus = 'signed-out';
  await rerender(null);
  expect(dayRef.current![0]).toBeNull();

  mockStatus = 'signed-in';
  await rerender(null);
  expect(dayRef.current![0]).toBeNull();
});
