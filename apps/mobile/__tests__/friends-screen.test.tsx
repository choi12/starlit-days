// 친구 화면이 「친구」(오늘 창문 불빛)·「신청」(받은·보낸 신청)·「찾기」 세 탭으로 나뉘고 받은 신청이 있으면 「신청」 탭부터 열며, 받으면 친구 소식 점을 지우고 본 시각을 남기며,
// 수락·거절·취소를 보내 목록을 고치고, 한도·사라진 신청을 알리거나 처리한 것으로 보고, 모습·닉네임으로 그 사람의 방을 열고,
// 친구 「⋯」에서 끊거나 차단하면 다시 받고, 받지 못하면 다시 불러오며, 다시 보이면 다시 받고,
// 핸들 검색 칸이 정확히 같은 핸들의 회원을 찾아 그 방을 열고 찾지 못하면 알리는지 확인하는 테스트
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { Friends, HandleMatch } from '@starlit-days/shared';

import FriendsScreen from '../src/app/(tabs)/friends';
import {
  FriendNewsProvider,
  useFriendNews,
} from '../src/friends/friend-news-context';
import { Text } from '../src/ui/text';
import { type Call, mockApi } from '../test-support/mock-api';
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

// 앱을 켤 때 받은 내 정보에 본 적 없는 친구 소식이 있다. 내 핸들은 nabi_7이다. 체험 회원인지는 테스트가 바꾼다
let mockDemo: { expiresAt: string } | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    me: { friends: true, handle: 'nabi_7', demo: mockDemo },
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
  router: {
    canGoBack: () => true,
    back: jest.fn(),
    push: jest.fn(),
  },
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

// 핸들 검색이 찾는 회원(핸들 → 회원). 없는 핸들은 404다
const HANDLES: Record<string, HandleMatch> = {
  bear_cub: {
    avatar: DEFAULT_AVATARS.m,
    nickname: '곰돌이',
    roomKey: 'bearcubbearcubbe',
  },
};

type Reply = Friends | [number, string?];
// 목록 요청에는 lists를 차례로(마지막 답은 계속) 주고, 신청 처리는 action 상태 코드로 답하는 가짜 서버.
// 핸들 검색은 HANDLES로 답하고, 본 시각 남기기·끊기·차단은 늘 성공한다
function serve(lists: Reply[], action: [number, string?] = [204]) {
  return mockApi((method, path) => {
    if (method === 'GET' && path.startsWith('/handles/')) {
      const match = HANDLES[path.slice('/handles/'.length)];
      return match ? [200, match] : [404, { error: 'not-found' }];
    }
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

// 「친구」 탭 아이콘이 읽는 친구 소식을 글자로 드러낸다
function FriendNewsProbe() {
  const [unseen] = useFriendNews();
  return unseen ? <Text>친구 소식 있음</Text> : null;
}

const tree = () => (
  <FriendNewsProvider>
    <FriendNewsProbe />
    <TestQuery>
      <SafeArea>
        <FriendsScreen />
      </SafeArea>
    </TestQuery>
  </FriendNewsProvider>
);

const button = (name: string) => screen.getByRole('button', { name });
const tab = (name: string) => screen.getByRole('tab', { name });
const RECEIVED_TAB = '신청, 받은 신청 1개';

// 목록을 받은 뒤 「신청」 탭 안의 「보낸 신청」 작은 탭을 열고 그 버튼을 찾는다
async function sentButton(name: string) {
  await fireEvent.press(
    await screen.findByRole('tab', { name: '보낸 신청 1' }),
  );
  return button(name);
}

// 목록을 받은 뒤 그 탭을 연다
async function openTab(name: string) {
  await screen.findByRole('tab', { name: RECEIVED_TAB });
  await fireEvent.press(tab(name));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockDemo = null;
});

test('받은 신청이 있으면 「신청」 탭부터 열어 받은·보낸 신청을 보이고, 받으면 점을 지우고 가장 늦은 소식까지 본 것으로 남긴다', async () => {
  const calls = serve([friendList()]);
  await render(tree());

  expect(
    await screen.findByRole('tab', { name: '받은 신청 1' }),
  ).toBeSelected();
  expect(tab(RECEIVED_TAB)).toBeSelected();
  // 수는 탭 이름에 쓰지 않고 안의 작은 탭에 쓴다
  expect(tab(RECEIVED_TAB)).toHaveTextContent('신청', { exact: true });
  expect(tab('친구')).not.toBeSelected();
  expect(tab('찾기')).not.toBeSelected();
  expect(button('달빛 신청 수락')).toBeEnabled();
  expect(button('달빛 신청 거절')).toBeEnabled();
  expect(screen.queryByText('신청했어요')).toBeNull();

  await fireEvent.press(tab('보낸 신청 1'));
  expect(tab('보낸 신청 1')).toBeSelected();
  expect(screen.getByText('신청했어요')).toBeOnTheScreen();
  expect(button('햇살 신청 취소')).toBeEnabled();
  expect(screen.queryByText('달빛')).toBeNull();

  expect(screen.queryByText('친구 소식 있음')).toBeNull();
  expect(requests(calls)).toEqual(['GET /me/friends', 'PUT /me/friends/seen']);
  expect(calls[1]).toMatchObject({
    authorization: 'Bearer session-1',
    body: { latest: LATEST },
  });
});

test('「친구」 탭은 친구마다 오늘 창문 불빛을 보인다', async () => {
  serve([friendList()]);
  await render(tree());
  await openTab('친구');

  expect(tab('친구')).toBeSelected();
  expect(
    screen.getByRole('image', { name: '별빛의 창문, 오늘 불 켜짐' }),
  ).toBeOnTheScreen();
  // 닉네임을 아직 짓지 않은 회원은 「이웃」이라 부른다
  expect(
    screen.getByRole('image', { name: '이웃의 창문, 불 꺼짐' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('신청했어요')).toBeNull();
});

test('받은 신청이 없으면 「친구」 탭부터 열고, 친구도 신청도 없으면 탭마다 안내하며, 소식이 없으면 본 시각을 남기지 않는다', async () => {
  const calls = serve([
    friendList({ friends: [], received: [], sent: [], latest: null }),
  ]);
  await render(tree());

  expect(
    await screen.findByText(
      '아직 친구가 없어요. 이웃 방이나 「찾기」로 찾은 방에서 「친구 신청」을 누르고 상대가 수락하면 친구가 돼요.',
    ),
  ).toBeOnTheScreen();
  expect(tab('친구')).toBeSelected();
  expect(tab('신청')).toHaveTextContent('신청');

  await fireEvent.press(tab('신청'));
  expect(screen.getByText('받은 신청이 없어요.')).toBeOnTheScreen();
  await fireEvent.press(tab('보낸 신청 0'));
  expect(screen.getByText('보낸 신청이 없어요.')).toBeOnTheScreen();
  expect(requests(calls)).toEqual(['GET /me/friends']);
  expect(screen.queryByText('친구 소식 있음')).toBeNull();
});

test('목록이 오기 전에 탭을 골랐으면 받은 신청이 있어도 그 탭에 머문다', async () => {
  const calls = serve([friendList()]);
  const answer = globalThis.fetch;
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalThis.fetch = jest.fn(async (...args: Parameters<typeof fetch>) => {
    await gate;
    return answer(...args);
  }) as typeof fetch;
  await render(tree());

  await fireEvent.press(tab('찾기'));
  await act(async () => release());
  expect(
    await screen.findByRole('tab', { name: RECEIVED_TAB }),
  ).not.toBeSelected();
  expect(tab('찾기')).toBeSelected();
  expect(requests(calls)).toContain('GET /me/friends');
});

test('「수락」한 뒤 다시 받아 친구 목록에 보인다', async () => {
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
      await screen.findByRole('button', { name: '달빛 신청 수락' }),
    ),
  );
  expect(requests(calls).slice(2)).toEqual([
    'POST /me/friend-requests/11/accept',
    'GET /me/friends',
    'PUT /me/friends/seen',
  ]);
  // 수락한 뒤에도 「신청」 탭에 머물고, 받은 신청이 없어 탭의 점이 사라진다
  expect(screen.getByText('받은 신청이 없어요.')).toBeOnTheScreen();
  expect(tab('신청')).toBeSelected();
  await fireEvent.press(tab('친구'));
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
  '수락할 때 한도(%s)에 걸리면 까닭을 알리고 신청이 그대로다',
  async (code, message) => {
    serve([friendList()], [409, code]);
    await render(tree());

    await act(async () =>
      fireEvent.press(
        await screen.findByRole('button', { name: '달빛 신청 수락' }),
      ),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(button('달빛 신청 수락')).toBeEnabled();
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
  expect(tab('받은 신청 0')).toBeSelected();
  expect(screen.queryByText('달빛')).toBeNull();
});

test('보낸 신청을 「취소」하면 보낸 신청에서 빠진다', async () => {
  const calls = serve([friendList()]);
  await render(tree());

  const cancelButton = await sentButton('햇살 신청 취소');
  await act(async () => fireEvent.press(cancelButton));
  expect(requests(calls).at(-1)).toBe('DELETE /me/friend-requests/21');
  expect(tab('보낸 신청 0')).toBeSelected();
  expect(screen.queryByText('신청했어요')).toBeNull();
});

test('그사이 사라진 신청(404)은 처리한 것과 같고, 처리하지 못하면 알리고 신청이 그대로다', async () => {
  serve([friendList()], [404, 'not-found']);
  await render(tree());
  const cancelButton = await sentButton('햇살 신청 취소');
  await act(async () => fireEvent.press(cancelButton));
  expect(screen.queryByText('신청했어요')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  await screen.unmount();

  serve([friendList()], [500, 'boom']);
  await render(tree());
  const retryButton = await sentButton('햇살 신청 취소');
  await act(async () => fireEvent.press(retryButton));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(screen.getByText('신청했어요')).toBeOnTheScreen();
});

test('모습이나 닉네임을 누르면 그 사람의 방을 방 열쇠로 연다', async () => {
  serve([friendList()]);
  await render(tree());

  await fireEvent.press(await screen.findByText('달빛'));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'moonlightmoonlig' },
  });
  await fireEvent.press(tab('친구'));
  await fireEvent.press(button('별빛의 방 가기'));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'starlightstarlig' },
  });
});

test('친구 닉네임 아래 「놀러 가기」로도 그 친구의 방을 연다', async () => {
  serve([friendList()]);
  await render(tree());
  await openTab('친구');

  await fireEvent.press(button('별빛의 방에 놀러 가기'));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'starlightstarlig' },
  });
  // 닉네임이 없는 친구는 「이웃」이라 부른다
  expect(button('이웃의 방에 놀러 가기')).toBeOnTheScreen();
});

test('친구 「⋯」에서 친구를 끊으면 그 열쇠로 끊고 다시 받아 그 친구가 빠진다', async () => {
  const [star, noName] = friendList().friends;
  const calls = serve([friendList(), friendList({ friends: [noName] })]);
  mockConfirm.mockResolvedValue(true);
  await render(tree());
  await openTab('친구');

  await act(() => fireEvent.press(button('별빛 메뉴')));
  await act(() => fireEvent.press(button('친구 끊기')));
  expect(requests(calls).slice(2)).toEqual([
    `DELETE /me/friends/${star.roomKey}`,
    'GET /me/friends',
    'PUT /me/friends/seen',
  ]);
  expect(
    screen.queryByRole('image', { name: '별빛의 창문, 오늘 불 켜짐' }),
  ).toBeNull();
  expect(
    screen.getByRole('image', { name: '이웃의 창문, 불 꺼짐' }),
  ).toBeOnTheScreen();
});

test('친구 「⋯」에서 차단하면 그 열쇠로 차단하고 다시 받는다', async () => {
  const calls = serve([friendList()]);
  mockConfirm.mockResolvedValue(true);
  await render(tree());
  await openTab('친구');

  await act(() => fireEvent.press(button('별빛 메뉴')));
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
  expect(tab('받은 신청 1')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('친구 소식 있음')).toBeNull();
});

test('탭이 다시 보이면 다시 받는다', async () => {
  const calls = serve([friendList()]);
  await render(tree());
  await screen.findByRole('tab', { name: '받은 신청 1' });

  mockFocused = false;
  await screen.rerender(tree());
  mockFocused = true;
  await screen.rerender(tree());
  await screen.findByRole('tab', { name: '받은 신청 1' });
  expect(requests(calls).filter((r) => r === 'GET /me/friends')).toHaveLength(
    2,
  );

  // 하단 탭 화면이라 뒤로가기가 없다
  expect(screen.queryByRole('button', { name: '돌아가기' })).toBeNull();
});

const searchInput = () => screen.getByLabelText('찾을 핸들');

async function search(text: string) {
  await fireEvent.changeText(searchInput(), text);
  await act(() => fireEvent.press(button('찾기')));
}

test('「찾기」 탭은 핸들 검색 칸 아래에 내 핸들을 보인다', async () => {
  serve([friendList()]);
  await render(tree());
  await openTab('찾기');

  expect(
    screen.getByText('내 핸들 @nabi_7 · 설정에서 바꿀 수 있어요.'),
  ).toBeOnTheScreen();
});

test('체험 회원은 핸들을 바꿀 수 없어서 「찾기」 탭의 내 핸들 옆에 그렇게 알린다', async () => {
  mockDemo = { expiresAt: '2026-12-01T13:04:36.000Z' };
  serve([friendList()]);
  await render(tree());
  await openTab('찾기');

  expect(
    screen.getByText('내 핸들 @nabi_7 · 체험판에서는 바꿀 수 없어요.'),
  ).toBeOnTheScreen();
});

test('핸들을 찾으면 그 회원의 모습·닉네임을 보이고, 「놀러 가기」나 모습으로 그 방을 연다. 앞의 @와 대문자는 맞춰 묻는다', async () => {
  const calls = serve([friendList()]);
  await render(tree());
  await openTab('찾기');

  await search(' @Bear_Cub ');
  expect(requests(calls)).toContain('GET /handles/bear_cub');
  expect(screen.getByText('곰돌이')).toBeOnTheScreen();
  // 닉네임 아래에 넣은 핸들을 맞춘 꼴로 보인다
  expect(screen.getByText('@bear_cub')).toBeOnTheScreen();

  await fireEvent.press(button('놀러 가기'));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'bearcubbearcubbe' },
  });
  mockRouter.push.mockClear();
  await fireEvent.press(button('곰돌이의 방 가기'));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'bearcubbearcubbe' },
  });

  // 글자를 고치면 결과를 지운다
  await fireEvent.changeText(searchInput(), 'bear_cu');
  expect(screen.queryByText('곰돌이')).toBeNull();
  expect(screen.queryByText('@bear_cub')).toBeNull();
});

test('찾지 못하면 알리고, 엔터로도 찾는다', async () => {
  const calls = serve([friendList()]);
  await render(tree());
  await openTab('찾기');

  await fireEvent.changeText(searchInput(), 'nobody');
  await act(() => fireEvent(searchInput(), 'submitEditing'));
  expect(requests(calls)).toContain('GET /handles/nobody');
  expect(screen.getByRole('alert')).toHaveTextContent(
    '이 핸들을 쓰는 이웃을 찾지 못했어요.',
  );
});

test('비었거나 규칙에 맞지 않거나 내 핸들이면 서버에 묻지 않고 알린다', async () => {
  const calls = serve([friendList()]);
  await render(tree());
  await openTab('찾기');

  for (const [text, message] of [
    ['', '찾을 핸들을 적어 주세요.'],
    ['@', '찾을 핸들을 적어 주세요.'],
    ['abc', '핸들은 영문·숫자·밑줄(_)로 4~15자예요.'],
    ['별빛별빛', '핸들은 영문·숫자·밑줄(_)로 4~15자예요.'],
    ['@Nabi_7', '내 핸들이에요. 친구에게 알려 주세요.'],
  ]) {
    await search(text);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
  }
  expect(requests(calls).filter((r) => r.startsWith('GET /handles'))).toEqual(
    [],
  );
});
