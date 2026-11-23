// 「모은 물건」 화면이 물건을 종류별로 묶어 놓인 물건을 표시하고, 놓기(앞 빈 칸)·빼기·바꾸기(칸 하나는 바로, 둘이면 칸 고르기)와
// 지운 습관의 버리기(확인한 뒤)를 서버에 보내며 누른 버튼만 기다림을 보이고, 빈 목록·오류를 알리는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { CollectedItem } from '@starlit-days/shared';

import ItemsScreen from '../src/app/items';
import { colors } from '../src/ui/styles';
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
  useIsFocused: () => true,
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock };
}>('expo-router');
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));

const item = (
  id: number,
  title: string,
  kind: CollectedItem['kind'],
  slot: number | null,
  days = 0,
  deleted = false,
): CollectedItem => ({ id, title, kind, slot, days, deleted });

// 목록은 items로, 놓기·버리기는 put 상태 코드로 답하는 가짜 서버. 목록 답을 배열 여럿으로 주면 차례로 준다
function serve(lists: (CollectedItem[] | number)[], put = 204) {
  return mockApi((method) => {
    if (method === 'PUT' || method === 'DELETE')
      return [put, put === 204 ? undefined : {}];
    const list = lists.length > 1 ? lists.shift()! : lists[0];
    return typeof list === 'number' ? [list, {}] : [200, { items: list }];
  });
}

const requests = (calls: { method: string; path: string }[]) =>
  calls.map(({ method, path }) => `${method} ${path}`);

async function renderItems() {
  await render(
    <SafeArea>
      <TestQuery>
        <ItemsScreen />
      </TestQuery>
    </SafeArea>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockConfirm.mockResolvedValue(true);
});

test('종류별로 묶어 습관 이름·키운 날 수와 놓기·빼기·바꾸기 버튼을 보인다', async () => {
  serve([
    [
      item(1, '그림 그리기', 'frame', 0, 30, true),
      item(2, '물 마시기', 'pot', 1, 15),
      item(3, '스트레칭', 'pot', null),
      item(4, '사진 찍기', 'frame', null, 2),
    ],
  ]);
  await renderItems();

  expect(
    await screen.findByRole('header', { name: '화분 · 방에 1/2칸' }),
  ).toBeOnTheScreen();
  // 종류는 화분·액자·책장·운동화·편지함 차례이고, 모은 물건이 없는 종류는 보이지 않는다
  expect(
    screen.getAllByRole('header').map((header) => header.props.children),
  ).toEqual(['모은 물건', '화분 · 방에 1/2칸', '액자 · 방에 1/1칸']);
  expect(
    screen.getByLabelText('키운 날 15일(15일 더 하면 자라요)'),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText('키운 날 0일(1일 더 하면 자라요)'),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('키운 날 30일(다 자랐어요)')).toBeOnTheScreen();
  expect(screen.getByText('지운 습관')).toBeOnTheScreen();
  for (const name of [
    '물 마시기 빼기',
    '스트레칭 놓기',
    '그림 그리기 빼기',
    '사진 찍기 바꾸기',
  ])
    expect(screen.getByRole('button', { name })).toBeOnTheScreen();
  // 방에 놓인 줄은 표시하고, 방에 넣는 버튼(놓기·바꾸기)은 채워서 빼기와 구분한다
  expect(screen.getAllByText('방에 있어요')).toHaveLength(2);
  const fill = (name: string) =>
    StyleSheet.flatten(screen.getByRole('button', { name }).props.style)
      .backgroundColor;
  expect(fill('스트레칭 놓기')).toBe(colors.accent);
  expect(fill('사진 찍기 바꾸기')).toBe(colors.accent);
  expect(fill('물 마시기 빼기')).toBe(colors.quiet);
});

test('보내는 동안 누른 버튼만 흐리게 하고, 끝날 때까지 다른 버튼은 받지 않는다', async () => {
  const list = [item(3, '스트레칭', 'pot', null), item(6, '산책', 'pot', null)];
  const puts: string[] = [];
  let release = () => {};
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method === 'PUT') {
      puts.push(new URL(url).pathname);
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return { ok: true, status: 204, json: async () => undefined };
    }
    return { ok: true, status: 200, json: async () => ({ items: list }) };
  }) as unknown as typeof fetch;
  await renderItems();

  const pressed = await screen.findByRole('button', { name: '스트레칭 놓기' });
  await fireEvent.press(pressed);
  const other = screen.getByRole('button', { name: '산책 놓기' });
  const opacity = (button: typeof other) =>
    StyleSheet.flatten(button.props.style).opacity;
  expect(opacity(screen.getByRole('button', { name: '스트레칭 놓기' }))).toBe(
    0.4,
  );
  expect(opacity(other)).toBeUndefined();
  expect(other).toBeDisabled();
  await fireEvent.press(other);
  expect(puts).toEqual(['/me/items/3/slot']);

  await act(async () => release());
  expect(screen.getByRole('button', { name: '산책 놓기' })).toBeEnabled();
});

test('놓기는 그 종류의 앞 빈 칸에 놓고, 빼기는 칸을 비우고, 그 뒤 목록을 다시 받는다', async () => {
  // 처음에는 화분 두 칸이 모두 비었고, 「스트레칭」을 놓은 뒤에는 첫 칸이 찬다
  const calls = serve([
    [item(3, '스트레칭', 'pot', null), item(6, '산책', 'pot', null)],
    [item(3, '스트레칭', 'pot', 0), item(6, '산책', 'pot', null)],
  ]);
  await renderItems();

  const place = await screen.findByRole('button', { name: '스트레칭 놓기' });
  await act(() => fireEvent.press(place));
  expect(requests(calls)).toEqual([
    'GET /me/items',
    'PUT /me/items/3/slot',
    'GET /me/items',
  ]);
  expect(calls[1].body).toEqual({ slot: 0 });
  expect(calls[1].authorization).toBe('Bearer session-1');

  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '산책 놓기' })),
  );
  expect(requests(calls)[3]).toBe('PUT /me/items/6/slot');
  expect(calls[3].body).toEqual({ slot: 1 });

  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '스트레칭 빼기' })),
  );
  expect(requests(calls)[5]).toBe('PUT /me/items/3/slot');
  expect(calls[5].body).toEqual({ slot: null });
});

test('칸이 하나인 종류가 다 찼으면 바꾸기로 바로 그 칸에 놓는다', async () => {
  const calls = serve([
    [item(1, '그림 그리기', 'frame', 0), item(4, '사진 찍기', 'frame', null)],
  ]);
  await renderItems();
  const swap = await screen.findByRole('button', { name: '사진 찍기 바꾸기' });
  await act(() => fireEvent.press(swap));
  expect(requests(calls)[1]).toBe('PUT /me/items/4/slot');
  expect(calls[1].body).toEqual({ slot: 0 });
});

test('칸이 둘인 종류가 다 찼으면 어느 칸의 물건과 바꿀지 고른다', async () => {
  const calls = serve([
    [
      item(2, '물 마시기', 'pot', 0),
      item(3, '스트레칭', 'pot', 1),
      item(5, '산책', 'pot', null),
    ],
  ]);
  await renderItems();
  await fireEvent.press(
    await screen.findByRole('button', { name: '산책 바꾸기' }),
  );

  expect(
    screen.getByRole('header', { name: '어느 칸의 물건과 바꿀까요?' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: '화분 칸 1, 물 마시기' }),
  ).toBeOnTheScreen();
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: '화분 칸 2, 스트레칭' }),
    ),
  );
  expect(requests(calls)[1]).toBe('PUT /me/items/5/slot');
  expect(calls[1].body).toEqual({ slot: 1 });
  expect(
    screen.queryByRole('header', { name: '어느 칸의 물건과 바꿀까요?' }),
  ).toBeNull();
});

test('모은 물건이 없으면 안내하고, 돌아가기로 돌아간다', async () => {
  serve([[]]);
  await renderItems();
  expect(
    await screen.findByText(
      '아직 모은 물건이 없어요. 반복 할 일을 만들 때 키울 물건을 고르면 여기에 모여요.',
    ),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(mockRouter.back).toHaveBeenCalled();
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
  serve([500, [item(2, '물 마시기', 'pot', 0)]]);
  await renderItems();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' })),
  );
  expect(
    await screen.findByRole('button', { name: '물 마시기 빼기' }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('지운 습관에만 「버리기」가 있고, 확인하면 버린 뒤 목록을 다시 받는다', async () => {
  const calls = serve([
    [
      item(1, '그림 그리기', 'frame', 0, 30, true),
      item(2, '물 마시기', 'pot', 1, 15),
    ],
    [item(2, '물 마시기', 'pot', 1, 15)],
  ]);
  await renderItems();
  const discard = await screen.findByRole('button', {
    name: '그림 그리기 버리기',
  });
  expect(screen.queryByRole('button', { name: '물 마시기 버리기' })).toBeNull();

  await act(() => fireEvent.press(discard));
  expect(mockConfirm).toHaveBeenCalledWith(
    '물건을 버릴까요?',
    '버린 물건은 되돌릴 수 없어요. 받은 별은 그대로예요.',
    '버리기',
    '그림 그리기',
  );
  expect(requests(calls)).toEqual([
    'GET /me/items',
    'DELETE /me/items/1',
    'GET /me/items',
  ]);
  expect(calls[1].authorization).toBe('Bearer session-1');
  expect(screen.queryByText('그림 그리기')).toBeNull();
});

test('버리기 확인 창에서 취소하면 버리지 않고, 버리지 못하면 알린다', async () => {
  const calls = serve([[item(1, '그림 그리기', 'frame', 0, 30, true)]], 409);
  await renderItems();
  const discard = await screen.findByRole('button', {
    name: '그림 그리기 버리기',
  });
  mockConfirm.mockResolvedValueOnce(false);
  await act(() => fireEvent.press(discard));
  expect(requests(calls)).toEqual(['GET /me/items']);

  await act(() => fireEvent.press(discard));
  expect(requests(calls)).toEqual(['GET /me/items', 'DELETE /me/items/1']);
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  expect(screen.getByText('그림 그리기')).toBeOnTheScreen();
});

test('놓지 못하면 알리고 목록은 그대로 둔다', async () => {
  const calls = serve([[item(3, '스트레칭', 'pot', null)]], 500);
  await renderItems();
  const place = await screen.findByRole('button', { name: '스트레칭 놓기' });
  await act(() => fireEvent.press(place));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(requests(calls)).toEqual(['GET /me/items', 'PUT /me/items/3/slot']);
  expect(
    screen.getByRole('button', { name: '스트레칭 놓기' }),
  ).toBeOnTheScreen();
});
