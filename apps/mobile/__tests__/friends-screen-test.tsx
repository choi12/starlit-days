// 친구 화면이 받은 신청·친구(오늘 창문 불빛)·보낸 신청을 차례로 보이고, 받으면 친구 소식 점을 지우고 본 시각을 남기며,
// 받아 주기·거절·취소를 보내 목록을 고치고, 한도·사라진 신청을 알리거나 처리한 것으로 보고, 모습·닉네임으로 그 사람의 방을 열고,
// 친구 「⋯」에서 끊거나 차단하면 다시 받고, 받지 못하면 다시 불러오며, 다시 보이면 다시 받는지 확인하는 테스트
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import FriendsScreen from '../src/app/friends';
import type { Friends } from '../src/friends/api';
import {
  FriendNewsProvider,
  useFriendNews,
} from '../src/friends/friend-news-context';
import { Text } from '../src/ui/text';
import { type Call, mockApi } from '../test-support/mock-api';
import { SafeArea } from '../test-support/safe-area';

// 앱을 켤 때 받은 내 정보에 본 적 없는 친구 소식이 있다
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    me: { friends: true },
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));
// 화면이 보이는지는 테스트가 바꾼다
let mockFocused = true;
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useIsFocused: () => mockFocused,
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock; push: jest.Mock };
}>('expo-router');

const LATEST = '2026-11-18T03:00:00.000Z';

function friendList(overrides: Partial<Friends> = {}): Friends {
  return {
    friends: [
      {
        avatar: DEFAULT_AVATARS.f,
        nickname: '별빛',
        roomKey: 'starlightstarlig',
        lit: true,
      },
      {
        avatar: DEFAULT_AVATARS.m,
        nickname: null,
        roomKey: 'noname0000000000',
        lit: false,
      },
    ],
    received: [
      {
        id: 11,
        avatar: DEFAULT_AVATARS.m,
        nickname: '달빛',
        roomKey: 'moonlightmoonlig',
        requestedAt: LATEST,
      },
    ],
    sent: [
      {
        id: 21,
        avatar: DEFAULT_AVATARS.f,
        nickname: '햇살',
        roomKey: 'sunshinesunshine',
        requestedAt: '2026-11-17T03:00:00.000Z',
      },
    ],
    latest: LATEST,
    ...overrides,
  };
}

type Reply = Friends | [number, string?];
// 목록 요청에는 lists를 차례로(마지막 답은 계속) 주고, 신청 처리는 action 상태 코드로 답하는 가짜 서버.
// 본 시각 남기기·끊기·차단은 늘 성공한다
function serve(lists: Reply[], action: [number, string?] = [204]) {
  return mockApi((method, path) => {
    if (method === 'GET' && path === '/me/friends') {
      const reply = lists.length > 1 ? lists.shift()! : lists[0];
      return Array.isArray(reply)
        ? [reply[0], { error: reply[1] ?? 'boom' }]
        : [200, reply];
    }
    if (path.startsWith('/me/friend-requests/'))
      return [action[0], action[1] && { error: action[1] }];
    return [204];
  });
}

const requests = (calls: Call[]) =>
  calls.map(({ method, path }) => `${method} ${path}`);

// 「이웃」 탭 아이콘이 읽는 친구 소식을 글자로 드러낸다
function FriendNewsProbe() {
  const [unseen] = useFriendNews();
  return unseen ? <Text>친구 소식 있음</Text> : null;
}

const tree = () => (
  <FriendNewsProvider>
    <FriendNewsProbe />
    <SafeArea>
      <FriendsScreen />
    </SafeArea>
  </FriendNewsProvider>
);

const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
});

test('받은 신청·친구·보낸 신청을 차례로 보이고, 친구는 오늘 창문 불빛을 보이며, 받으면 점을 지우고 가장 늦은 소식까지 본 것으로 남긴다', async () => {
  const calls = serve([friendList()]);
  await render(tree());

  expect(
    await screen.findByRole('header', { name: '받은 신청 1' }),
  ).toBeOnTheScreen();
  expect(
    screen.getAllByRole('header').map((node) => node.props.children),
  ).toEqual(['친구', '받은 신청 1', '친구 2', '보낸 신청 1']);
  expect(
    screen.getByRole('image', { name: '별빛의 창문, 오늘 불 켜짐' }),
  ).toBeOnTheScreen();
  // 닉네임을 아직 짓지 않은 회원은 「이웃」이라 부른다
  expect(
    screen.getByRole('image', { name: '이웃의 창문, 불 꺼짐' }),
  ).toBeOnTheScreen();
  expect(button('달빛 신청 받아 주기')).toBeEnabled();
  expect(button('달빛 신청 거절')).toBeEnabled();
  expect(screen.getByText('신청했어요')).toBeOnTheScreen();
  expect(button('햇살 신청 취소')).toBeEnabled();

  expect(screen.queryByText('친구 소식 있음')).toBeNull();
  expect(requests(calls)).toEqual(['GET /me/friends', 'PUT /me/friends/seen']);
  expect(calls[1]).toMatchObject({
    authorization: 'Bearer session-1',
    body: { latest: LATEST },
  });
});

test('친구도 신청도 없으면 안내하고, 소식이 없으면 본 시각을 남기지 않는다', async () => {
  const calls = serve([
    friendList({ friends: [], received: [], sent: [], latest: null }),
  ]);
  await render(tree());

  expect(
    await screen.findByText(
      '아직 친구가 없어요. 이웃 방에서 「친구 신청」을 누르고 상대가 받아 주면 친구가 돼요.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getAllByRole('header').map((node) => node.props.children),
  ).toEqual(['친구', '친구 0']);
  expect(requests(calls)).toEqual(['GET /me/friends']);
  expect(screen.queryByText('친구 소식 있음')).toBeNull();
});

test('「받아 주기」로 받아 준 뒤 다시 받아 친구 목록에 보인다', async () => {
  const after = friendList({
    received: [],
    friends: [
      {
        avatar: DEFAULT_AVATARS.m,
        nickname: '달빛',
        roomKey: 'moonlightmoonlig',
        lit: false,
      },
    ],
  });
  const calls = serve([friendList(), after]);
  await render(tree());

  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: '달빛 신청 받아 주기' }),
    ),
  );
  expect(requests(calls).slice(2)).toEqual([
    'POST /me/friend-requests/11/accept',
    'GET /me/friends',
    'PUT /me/friends/seen',
  ]);
  expect(screen.queryByRole('header', { name: '받은 신청 1' })).toBeNull();
  expect(
    screen.getByRole('image', { name: '달빛의 창문, 불 꺼짐' }),
  ).toBeOnTheScreen();
});

test.each([
  [
    'friend-limit',
    '친구는 100명까지예요. 친구를 끊으면 새 친구를 맺을 수 있어요.',
  ],
  [
    'their-friend-limit',
    '이 이웃은 친구가 가득 차서 지금은 친구가 될 수 없어요.',
  ],
])(
  '받아 줄 때 한도(%s)에 걸리면 까닭을 알리고 신청이 그대로다',
  async (code, message) => {
    serve([friendList()], [409, code]);
    await render(tree());

    await act(async () =>
      fireEvent.press(
        await screen.findByRole('button', { name: '달빛 신청 받아 주기' }),
      ),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(button('달빛 신청 받아 주기')).toBeEnabled();
  },
);

test('「거절」하면 받은 신청에서 빠진다', async () => {
  const calls = serve([friendList()]);
  await render(tree());

  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: '달빛 신청 거절' }),
    ),
  );
  expect(requests(calls).at(-1)).toBe('POST /me/friend-requests/11/reject');
  expect(screen.queryByRole('header', { name: '받은 신청 1' })).toBeNull();
  expect(screen.queryByText('달빛')).toBeNull();
});

test('보낸 신청을 「취소」하면 보낸 신청에서 빠진다', async () => {
  const calls = serve([friendList()]);
  await render(tree());

  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: '햇살 신청 취소' }),
    ),
  );
  expect(requests(calls).at(-1)).toBe('DELETE /me/friend-requests/21');
  expect(screen.queryByRole('header', { name: '보낸 신청 1' })).toBeNull();
  expect(screen.queryByText('신청했어요')).toBeNull();
});

test('그사이 사라진 신청(404)은 처리한 것과 같고, 처리하지 못하면 알리고 신청이 그대로다', async () => {
  serve([friendList()], [404, 'not-found']);
  await render(tree());
  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: '햇살 신청 취소' }),
    ),
  );
  expect(screen.queryByText('신청했어요')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  await screen.unmount();

  serve([friendList()], [500, 'boom']);
  await render(tree());
  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: '햇살 신청 취소' }),
    ),
  );
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(screen.getByText('신청했어요')).toBeOnTheScreen();
});

test('모습이나 닉네임을 누르면 그 사람의 방을 방 열쇠로 연다', async () => {
  serve([friendList()]);
  await render(tree());

  await fireEvent.press(
    await screen.findByRole('button', { name: '별빛의 방 가기' }),
  );
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'starlightstarlig' },
  });
  await fireEvent.press(screen.getByText('달빛'));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'moonlightmoonlig' },
  });
});

test('친구 「⋯」에서 친구를 끊으면 그 열쇠로 끊고 다시 받아 그 친구가 빠진다', async () => {
  const [star, noName] = friendList().friends;
  const calls = serve([friendList(), friendList({ friends: [noName] })]);
  mockConfirm.mockResolvedValue(true);
  await render(tree());

  await act(async () =>
    fireEvent.press(await screen.findByRole('button', { name: '별빛 메뉴' })),
  );
  await act(() => fireEvent.press(button('친구 끊기')));
  expect(requests(calls).slice(2)).toEqual([
    `DELETE /me/friends/${star.roomKey}`,
    'GET /me/friends',
    'PUT /me/friends/seen',
  ]);
  expect(
    screen.queryByRole('image', { name: '별빛의 창문, 오늘 불 켜짐' }),
  ).toBeNull();
  expect(screen.getByRole('header', { name: '친구 1' })).toBeOnTheScreen();
});

test('친구 「⋯」에서 차단하면 그 열쇠로 차단하고 다시 받는다', async () => {
  const calls = serve([friendList()]);
  mockConfirm.mockResolvedValue(true);
  await render(tree());

  await act(async () =>
    fireEvent.press(await screen.findByRole('button', { name: '별빛 메뉴' })),
  );
  await act(() => fireEvent.press(button('차단하기')));
  expect(calls.find(({ path }) => path === '/me/blocks')).toMatchObject({
    method: 'POST',
    body: { roomKey: 'starlightstarlig' },
  });
  expect(requests(calls).filter((r) => r === 'GET /me/friends')).toHaveLength(
    2,
  );
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다(점은 받을 때까지 그대로다)', async () => {
  serve([[500], friendList()]);
  await render(tree());

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(screen.getByText('친구 소식 있음')).toBeOnTheScreen();
  await act(() => fireEvent.press(button('다시 불러오기')));
  expect(screen.getByRole('header', { name: '친구 2' })).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('친구 소식 있음')).toBeNull();
});

test('화면이 다시 보이면 다시 받고, 돌아가기로 돌아간다', async () => {
  const calls = serve([friendList()]);
  await render(tree());
  await screen.findByRole('header', { name: '친구 2' });

  mockFocused = false;
  await screen.rerender(tree());
  mockFocused = true;
  await screen.rerender(tree());
  await screen.findByRole('header', { name: '친구 2' });
  expect(requests(calls).filter((r) => r === 'GET /me/friends')).toHaveLength(
    2,
  );

  await fireEvent.press(button('돌아가기'));
  expect(mockRouter.back).toHaveBeenCalled();
});
