// 「차단한 이웃」 화면이 차단한 이웃의 모습·닉네임을 받아 보이고, 비었으면 알리며, 확인 창을 거쳐 차단을 풀고(이미 풀었으면 빼기만),
// 풀지 못하거나 받지 못하면 알리는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import type { BlockedMember } from '@starlit-days/shared';

import BlocksScreen from '../src/app/blocks';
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
// 확인 창의 답은 테스트가 정한다
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
  },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock };
}>('expo-router');

const BLOCKS: BlockedMember[] = [
  {
    id: 8,
    avatar: { ...DEFAULT_AVATARS.m, pet: 'dog' },
    nickname: '콩떡',
    blockedAt: '2026-11-18T03:01:00.000Z',
  },
  {
    id: 5,
    avatar: DEFAULT_AVATARS.f,
    nickname: null,
    blockedAt: '2026-11-17T03:00:00.000Z',
  },
];

type Reply = { blocks: BlockedMember[] } | number;
// 목록은 lists를 차례로(숫자면 그 상태 코드로) 주고, 풀기는 unblock 상태 코드로 답하는 가짜 서버
function serve(lists: Reply[], unblock = 204) {
  return mockApi((method) => {
    if (method === 'DELETE')
      return [unblock, unblock === 204 ? undefined : { error: 'not-found' }];
    const list = lists.length > 1 ? lists.shift()! : lists[0];
    return typeof list === 'number' ? [list, {}] : [200, list];
  });
}

const requests = (calls: { method: string; path: string }[]) =>
  calls.map(({ method, path }) => `${method} ${path}`);

async function renderBlocks() {
  await render(
    <SafeArea>
      <TestQuery>
        <BlocksScreen />
      </TestQuery>
    </SafeArea>,
  );
}

async function unblock(name: string) {
  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: `${name} 차단 풀기` }),
    ),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockConfirm.mockResolvedValue(true);
});

test('차단한 이웃을 받은 순서대로 닉네임과 「풀기」로 보이고, 닉네임이 없으면 「이웃」이라 부른다', async () => {
  const calls = serve([{ blocks: BLOCKS }]);
  await renderBlocks();

  expect(await screen.findByText('콩떡')).toBeOnTheScreen();
  expect(screen.getByRole('header')).toHaveTextContent('차단한 이웃');
  expect(screen.getByText('이웃')).toBeOnTheScreen();
  expect(
    screen
      .getAllByRole('button', { name: /차단 풀기$/ })
      .map((b) => b.props.accessibilityLabel),
  ).toEqual(['콩떡 차단 풀기', '이웃 차단 풀기']);
  expect(requests(calls)).toEqual(['GET /me/blocks']);
  expect(calls[0].authorization).toBe('Bearer session-1');
});

test('차단한 이웃이 없으면 알린다', async () => {
  serve([{ blocks: [] }]);
  await renderBlocks();
  expect(await screen.findByText('차단한 이웃이 없어요.')).toBeOnTheScreen();
});

test('묻고 풀면 그 차단 번호로 풀고 목록에서 빼며, 취소하면 풀지 않는다', async () => {
  const calls = serve([{ blocks: BLOCKS }]);
  mockConfirm.mockResolvedValueOnce(false);
  await renderBlocks();
  await unblock('콩떡');
  expect(mockConfirm).toHaveBeenCalledWith(
    '콩떡 님 차단을 풀까요?',
    '서로의 건물에 다시 들어올 수 있고, 내 방명록과 소식에서도 다시 보여요.',
    '풀기',
  );
  expect(requests(calls)).toEqual(['GET /me/blocks']);

  await unblock('콩떡');
  expect(requests(calls)).toEqual(['GET /me/blocks', 'DELETE /me/blocks/8']);
  expect(screen.queryByText('콩떡')).toBeNull();
  expect(screen.getByText('이웃')).toBeOnTheScreen();
});

test('이미 풀었으면(404) 목록에서 빼기만 하고, 풀지 못하면 알리고 그대로 둔다', async () => {
  serve([{ blocks: BLOCKS }], 404);
  await renderBlocks();
  await unblock('콩떡');
  expect(screen.queryByText('콩떡')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  await screen.unmount();

  serve([{ blocks: BLOCKS }], 500);
  await renderBlocks();
  await unblock('콩떡');
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(screen.getByText('콩떡')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '콩떡 차단 풀기' })).toBeEnabled();
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
  serve([500, { blocks: BLOCKS }]);
  await renderBlocks();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' })),
  );
  expect(await screen.findByText('콩떡')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('돌아가기로 설정으로 돌아간다', async () => {
  serve([{ blocks: BLOCKS }]);
  await renderBlocks();
  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(mockRouter.back).toHaveBeenCalled();
});
