// 할 일 만들기·고치기 입력(제목 검사, 한 번·매일·매주와 요일, 키울 물건, 달력, 종류 고정, 끝낸 할 일의 날짜, 지우기)을 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { TodoView } from '@starlit-days/shared';

import { TodoForm } from '../src/todos/todo-form';
import { mockApi } from '../test-support/mock-api';
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
  },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock };
}>('expo-router');
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));

// 2026-11-18(수)이 오늘이다
const TODAY = '2026-11-18';
const BANK: TodoView = {
  id: 2,
  title: '은행 가기',
  date: '2026-11-20',
  weekdays: null,
  item: null,
  done: false,
  sameDay: false,
  star: false,
};
const GYM: TodoView = {
  id: 3,
  title: '운동',
  date: '2026-11-16',
  weekdays: [1, 3],
  item: 'shoes',
  done: false,
  sameDay: false,
  star: false,
};
const ITEMS = ['화분', '액자', '책장', '운동화', '편지함'];

async function renderForm(todo: TodoView | null) {
  await render(
    <SafeArea>
      <TestQuery>
        <TodoForm today={TODAY} todo={todo} />
      </TestQuery>
    </SafeArea>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const radio = (name: string) => screen.getByRole('radio', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockConfirm.mockResolvedValue(true);
});

test('새 한 번짜리는 오늘을 골라 두고, 달력에서 오늘부터 고른다', async () => {
  const calls = mockApi(() => [201, { ...BANK, id: 9 }]);
  await renderForm(null);

  expect(screen.getByRole('header')).toHaveTextContent('할 일 더하기');
  expect(radio('한 번')).toBeChecked();
  expect(radio('11월 18일 수요일')).toBeChecked();
  expect(radio('11월 17일 화요일')).toBeDisabled();
  expect(screen.getByRole('button', { name: '지난달' })).toBeDisabled();
  expect(screen.queryByRole('radiogroup', { name: '키울 물건' })).toBeNull();

  await fireEvent.changeText(screen.getByLabelText('할 일'), '  은행 가기 ');
  await fireEvent.press(radio('11월 20일 금요일'));
  await fireEvent.press(button('더하기'));
  expect(calls).toEqual([
    {
      method: 'POST',
      path: '/todos',
      authorization: 'Bearer session-1',
      body: { title: '은행 가기', date: '2026-11-20' },
    },
  ]);
  expect(mockRouter.back).toHaveBeenCalled();
});

test('다음 달로 넘겨 날짜를 고른다', async () => {
  const calls = mockApi(() => [201, BANK]);
  await renderForm(null);
  await fireEvent.changeText(screen.getByLabelText('할 일'), '병원');

  await fireEvent.press(button('다음 달'));
  expect(screen.getByText('2026년 12월')).toBeOnTheScreen();
  await fireEvent.press(radio('12월 1일 화요일'));
  await fireEvent.press(button('더하기'));
  expect(calls[0].body).toEqual({ title: '병원', date: '2026-12-01' });
});

test('제목이 비었거나 100자를 넘으면 보내지 않고 알린다', async () => {
  const calls = mockApi(() => [201, BANK]);
  await renderForm(null);

  await fireEvent.changeText(screen.getByLabelText('할 일'), '   ');
  await fireEvent.press(button('더하기'));
  expect(screen.getByRole('alert')).toHaveTextContent('할 일을 적어 주세요.');

  // 이모지 100개는 100자다
  await fireEvent.changeText(screen.getByLabelText('할 일'), '🌙'.repeat(101));
  await fireEvent.press(button('더하기'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '할 일은 100자까지 적을 수 있어요.',
  );
  expect(calls).toHaveLength(0);

  await fireEvent.changeText(screen.getByLabelText('할 일'), '🌙'.repeat(100));
  await fireEvent.press(button('더하기'));
  expect(calls).toHaveLength(1);
});

test('매일은 일곱 요일을 보내고 오늘부터 시작한다', async () => {
  const calls = mockApi(() => [201, GYM]);
  await renderForm(null);
  await fireEvent.changeText(screen.getByLabelText('할 일'), '운동');

  await fireEvent.press(radio('매일'));
  expect(screen.getByText('오늘부터 시작해요.')).toBeOnTheScreen();
  expect(screen.queryByRole('radiogroup', { name: '날짜' })).toBeNull();
  await fireEvent.press(radio('화분'));
  await fireEvent.press(button('더하기'));
  expect(calls.at(-1)?.body).toEqual({
    title: '운동',
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    item: 'pot',
  });
});

test('반복은 키울 물건을 꼭 고른다. 처음에는 아무것도 고르지 않았다', async () => {
  const calls = mockApi(() => [201, GYM]);
  await renderForm(null);
  await fireEvent.changeText(screen.getByLabelText('할 일'), '물 마시기');

  await fireEvent.press(radio('매일'));
  for (const name of ITEMS) expect(radio(name)).not.toBeChecked();
  await fireEvent.press(button('더하기'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '키울 물건을 골라 주세요.',
  );
  expect(calls).toHaveLength(0);

  await fireEvent.press(radio('편지함'));
  expect(radio('편지함')).toBeChecked();
  await fireEvent.press(radio('책장'));
  expect(radio('편지함')).not.toBeChecked();
  await fireEvent.press(button('더하기'));
  expect(calls[0].body).toMatchObject({ item: 'shelf' });
});

test('매주는 오늘 요일을 골라 두고, 고른 요일을 보내고, 하나도 없으면 알린다', async () => {
  const calls = mockApi(() => [201, GYM]);
  await renderForm(null);
  await fireEvent.changeText(screen.getByLabelText('할 일'), '운동');

  await fireEvent.press(radio('매주'));
  expect(screen.getByRole('checkbox', { name: '수요일' })).toBeChecked();
  await fireEvent.press(screen.getByRole('checkbox', { name: '수요일' }));
  await fireEvent.press(button('더하기'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '요일을 하나 이상 골라 주세요.',
  );
  expect(calls).toHaveLength(0);

  await fireEvent.press(screen.getByRole('checkbox', { name: '수요일' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: '월요일' }));
  await fireEvent.press(radio('운동화'));
  await fireEvent.press(button('더하기'));
  expect(calls[0].body).toEqual({
    title: '운동',
    weekdays: [1, 3],
    item: 'shoes',
  });
});

test('한 번짜리를 고치면 반복으로 바꿀 수 없고, 제목과 날짜를 보낸다', async () => {
  const calls = mockApi(() => [204]);
  await renderForm(BANK);

  expect(screen.getByRole('header')).toHaveTextContent('할 일 고치기');
  expect(screen.getByLabelText('할 일')).toHaveDisplayValue('은행 가기');
  expect(radio('매일')).toBeDisabled();
  expect(radio('매주')).toBeDisabled();
  expect(radio('11월 20일 금요일')).toBeChecked();

  await fireEvent.press(radio('11월 19일 목요일'));
  await fireEvent.press(button('저장하기'));
  expect(calls).toEqual([
    expect.objectContaining({
      method: 'PATCH',
      path: '/todos/2',
      body: { title: '은행 가기', date: '2026-11-19' },
    }),
  ]);
  expect(mockRouter.back).toHaveBeenCalled();
});

test('끝낸 한 번짜리는 날짜를 바꿀 수 없다', async () => {
  await renderForm({ ...BANK, date: TODAY, done: true });
  expect(radio('11월 18일 수요일')).toBeChecked();
  expect(radio('11월 19일 목요일')).toBeDisabled();
  expect(
    screen.getByText('끝낸 할 일은 날짜를 바꿀 수 없어요.'),
  ).toBeOnTheScreen();
});

test('반복을 고치면 매일과 매주 사이만 바꾸고 요일과 물건을 보낸다', async () => {
  const calls = mockApi(() => [204]);
  await renderForm(GYM);

  expect(radio('매주')).toBeChecked();
  expect(radio('한 번')).toBeDisabled();
  expect(screen.getByRole('checkbox', { name: '월요일' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: '수요일' })).toBeChecked();
  expect(radio('운동화')).toBeChecked();

  await fireEvent.press(radio('매일'));
  await fireEvent.press(button('저장하기'));
  expect(calls.at(-1)?.body).toEqual({
    title: '운동',
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    item: 'shoes',
  });
});

test('반복을 고칠 때 물건을 바꿔 보낸다', async () => {
  const calls = mockApi(() => [204]);
  await renderForm(GYM);
  await fireEvent.press(radio('액자'));
  expect(radio('운동화')).not.toBeChecked();
  await fireEvent.press(button('저장하기'));
  expect(calls).toEqual([
    expect.objectContaining({
      body: { title: '운동', weekdays: [1, 3], item: 'frame' },
    }),
  ]);
});

test('물건을 고르기 전에 만든 반복 할 일은 물건을 골라야 저장한다', async () => {
  const calls = mockApi(() => [204]);
  await renderForm({ ...GYM, item: null });

  for (const name of ITEMS) expect(radio(name)).not.toBeChecked();
  await fireEvent.press(button('저장하기'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '키울 물건을 골라 주세요.',
  );
  expect(calls).toHaveLength(0);

  await fireEvent.press(radio('화분'));
  await fireEvent.press(button('저장하기'));
  expect(calls).toEqual([
    expect.objectContaining({
      method: 'PATCH',
      path: '/todos/3',
      body: { title: '운동', weekdays: [1, 3], item: 'pot' },
    }),
  ]);
});

test('지우기는 확인한 뒤에만 지우고 돌아간다', async () => {
  const calls = mockApi(() => [204]);
  await renderForm(GYM);

  mockConfirm.mockResolvedValueOnce(false);
  await fireEvent.press(button('지우기'));
  expect(calls).toHaveLength(0);

  await fireEvent.press(button('지우기'));
  expect(mockConfirm).toHaveBeenLastCalledWith(
    '할 일을 지울까요?',
    '지운 할 일은 목록에서 사라져요.',
    '지우기',
  );
  expect(calls).toEqual([
    expect.objectContaining({ method: 'DELETE', path: '/todos/3' }),
  ]);
  expect(mockRouter.back).toHaveBeenCalled();
});

test('그 사이 날이 지나 서버가 지난 날짜라고 하면 다시 고르게 한다', async () => {
  mockApi(() => [400, { error: 'past-date' }]);
  await renderForm(null);
  await fireEvent.changeText(screen.getByLabelText('할 일'), '은행 가기');
  await fireEvent.press(button('더하기'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '지난 날짜예요. 날짜를 다시 골라 주세요.',
  );
  expect(button('더하기')).toBeEnabled();
  expect(mockRouter.back).not.toHaveBeenCalled();
});
