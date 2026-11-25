// 내 방 탭이 화면 크기에 맞춰 방을 그리고, 위 상태 표시에 별 수·가득 찬 병 수를 보이고, 놓인 물건을 배경과 함께 그리고,
// 탭으로 돌아오면 다시 받고, 설정으로 가고, 새 소식이면 소식 버튼에 점을 띄우고 소식 화면으로 가고, 받은 친구 소식으로 「친구」 탭 아이콘의 점을 고치고,
// 사람·펫이 움직이고, 펫을 누르면 반응하고, 꾸미기 상태에서 칸에 물건을 놓고 빼고, 그동안 모은 별을 병에 떨어뜨리고 펫이 말하며, 별이 없으면 펫이 별을 모으는 방법을 알리고,
// 이름을 묻지 않은 펫이 별 다음에 이름을 묻고 답을 저장하는지 확인하는 테스트
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  DEFAULT_ROOM_STYLE,
  avatarPerson,
  type PetKind,
} from '@starlit-days/pixel-art';
import { StyleSheet, type ViewStyle } from 'react-native';
import type { PetNames } from '@starlit-days/shared';

import { LOOK_F } from '../test-support/avatars';
import RoomScreen from '../src/app/(tabs)/index';
import { ApiError } from '../src/auth/api';
import {
  FriendNewsProvider,
  useFriendNews,
} from '../src/friends/friend-news-context';
import { Text } from '../src/ui/text';
import { mockApi as mockApiBase } from '../test-support/mock-api';

// 내 방 응답에 꾸미기·보유 별·산 아이템이 없으면 기본 꾸미기, 번 별만큼의 보유 별, 빈 목록을 채운다
const mockApi = (handler: Parameters<typeof mockApiBase>[0]) =>
  mockApiBase((method, path) => {
    const [status, body] = handler(method, path);
    return path === '/me/room' && status === 200 && body
      ? [
          status,
          {
            style: DEFAULT_ROOM_STYLE,
            balance: (body as { stars: number }).stars,
            unlocks: [],
            ...(body as object),
          },
        ]
      : [status, body];
  });
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: 'signed-in',
    me: { id: 7, avatar: mockAvatar, petNames: mockPetNames },
    reloadMe: jest.fn(),
    savePetName: mockSavePetName,
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
const mockAvatar = LOOK_F;
// 펫 이름은 테스트가 바꾼다. 처음에는 콩이(강아지)가 이름을 물었고 「그대로 둘래」로 답했다
let mockPetNames: PetNames = { dog: null };
const mockSavePetName = jest.fn(async (pet: PetKind, name: string | null) => {
  mockPetNames = { ...mockPetNames, [pet]: name };
});
// 배경을 그릴 때 받은 물건·가득 찬 병 수와, 유리병을 그릴 때 쌓인 별 수·떨어지는 별 자리를 본다
jest.mock('@starlit-days/pixel-art', () => {
  const actual = jest.requireActual<typeof import('@starlit-days/pixel-art')>(
    '@starlit-days/pixel-art',
  );
  return {
    ...actual,
    roomBackground: jest.fn(actual.roomBackground),
    starJar: jest.fn(actual.starJar),
  };
});
const { roomBackground: mockRoomBackground, starJar: mockStarJar } =
  jest.requireMock<{
    roomBackground: jest.Mock;
    starJar: jest.Mock;
  }>('@starlit-days/pixel-art');
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
// 탭이 보이는지는 테스트가 바꾼다
let mockFocused = true;
// 지금 화면 주소. 꾸미기 상태를 끝낼지 보는 테스트가 바꾼다
let mockPathname = '/';
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    push: jest.fn(),
  },
  useIsFocused: () => mockFocused,
  usePathname: () => mockPathname,
}));
const { router: mockRouter } = jest.requireMock<{
  router: { push: jest.Mock };
}>('expo-router');
// 기기의 동작 줄이기는 테스트가 바꾼다(처음에는 켜져 있어 움직이지 않는다)
let mockReduce = true;
jest.mock('../src/ui/motion', () => ({
  nativeDriver: false,
  useReduceMotion: () => mockReduce,
}));

// 부를 때마다 별 수를 차례로 돌려주는 가짜 서버. 숫자 대신 상태 코드 배열이면 그 오류를 준다
function serve(...replies: (number | [number])[]) {
  return mockApi(() => {
    const reply = replies.length > 1 ? replies.shift()! : replies[0];
    return Array.isArray(reply)
      ? [reply[0], { error: 'boom' }]
      : [200, { stars: reply, items: [] }];
  });
}

// 「친구」 탭 아이콘이 읽는 친구 소식을 글자로 드러낸다
function FriendNewsProbe() {
  const [unseen] = useFriendNews();
  return unseen ? <Text>친구 소식 있음</Text> : null;
}

const room = () => (
  <FriendNewsProvider>
    <FriendNewsProbe />
    <TestQuery>
      <SafeArea>
        <RoomScreen />
      </SafeArea>
    </TestQuery>
  </FriendNewsProvider>
);

// 탭 바를 뺀 390×761 화면으로 잰 것처럼 알린다
async function renderRoom() {
  await render(room());
  await fireEvent(screen.getByTestId('room-screen'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 761 } },
  });
}

// 그린 요소의 style. 글자 조각이면 없다
const styleOf = (node: string | { props: Record<string, unknown> }) =>
  typeof node === 'string' ? undefined : (node.props.style as ViewStyle);

// 상태 상자 이름(앞의 보유 별은 응답마다 달라 병 부분만 맞춘다)
const stats = (inJar: number, full: number) =>
  new RegExp(
    `^보유 별 \\d+개, 별빛 유리병 ${inJar}개 / 16개, 가득 찬 유리병 ${full}개$`,
  );

// 마지막으로 본 별 수를 기기에 저장해 둔다(회원 7)
const seen = (stars: number) =>
  AsyncStorage.setItem('seen-stars:7', String(stars));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockFocused = true;
  mockPathname = '/';
  mockReduce = true;
  mockPetNames = { dog: null };
});

test('화면을 잰 뒤 방을 그리고, 위에 지금 병의 별 수와 가득 찬 병 수를 보인다', async () => {
  const calls = serve(37);
  await render(room());
  expect(screen.queryByRole('image')).toBeNull();
  await fireEvent(screen.getByTestId('room-screen'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 761 } },
  });

  // 16개마다 병이 차서 37개는 가득 찬 병 2개와 별 5개다
  expect(await screen.findByLabelText(stats(5, 2))).toBeOnTheScreen();
  expect(screen.getByText('5/16')).toBeOnTheScreen();
  expect(screen.getByText('37')).toBeOnTheScreen();
  expect(
    screen.getByRole('image', { name: '내 캐릭터와 펫이 있는 방' }),
  ).toBeOnTheScreen();
  expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
    'GET /me/room',
  ]);
  expect(calls[0].authorization).toBe('Bearer session-1');
});

test('웹 스택이 위에 다른 화면을 열어 화면을 숨기면(크기 0) 방을 내리지 않는다', async () => {
  serve(37);
  await renderRoom();
  const scene = { name: '내 캐릭터와 펫이 있는 방' };
  expect(await screen.findByRole('image', scene)).toBeOnTheScreen();
  await fireEvent(screen.getByTestId('room-screen'), 'layout', {
    nativeEvent: { layout: { width: 0, height: 0 } },
  });
  expect(screen.getByRole('image', scene)).toBeOnTheScreen();
});

test('가득 찬 병이 선반 자리(8개)보다 많으면 7개를 놓고 가장 바깥 자리에 남은 수를 「+N」으로 보인다', async () => {
  // 가득 찬 병 10개와 지금 병의 별 3개
  serve(16 * 10 + 3);
  await renderRoom();
  expect(await screen.findByLabelText(stats(3, 10))).toBeOnTheScreen();
  expect(mockRoomBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    7,
    [],
    DEFAULT_ROOM_STYLE,
  );
  // 수는 방 설명(가득 찬 병 10개)으로 읽혀서 「+N」 표는 화면 읽기 프로그램에서 숨긴다
  expect(
    screen.getByTestId('shelf-more', { includeHiddenElements: true }),
  ).toHaveTextContent('+3');
});

test('가득 찬 병이 8개 이하면 「+N」 없이 모두 선반에 놓는다', async () => {
  serve(16 * 8);
  await renderRoom();
  expect(await screen.findByLabelText(stats(0, 8))).toBeOnTheScreen();
  expect(mockRoomBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    8,
    [],
    DEFAULT_ROOM_STYLE,
  );
  expect(
    screen.queryByTestId('shelf-more', { includeHiddenElements: true }),
  ).toBeNull();
});

test('방에 놓인 물건을 배경과 함께 그리고, 화면 읽기 프로그램에 종류를 알린다', async () => {
  const items = [
    { kind: 'shelf', slot: 0, days: 3 },
    { kind: 'pot', slot: 0, days: 1 },
    { kind: 'pot', slot: 1, days: 0 },
  ];
  mockApi(() => [200, { stars: 4, items }]);
  await renderRoom();

  expect(
    await screen.findByRole('image', {
      name: '내 캐릭터와 펫이 있는 방. 놓인 물건은 화분, 책장',
    }),
  ).toBeOnTheScreen();
  expect(mockRoomBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    0,
    items,
    DEFAULT_ROOM_STYLE,
  );
});

test('넓은 화면에서는 방을 가운데 480dp 폭으로 그린다', async () => {
  serve(0);
  await render(room());
  await fireEvent(screen.getByTestId('room-screen'), 'layout', {
    nativeEvent: { layout: { width: 1280, height: 671 } },
  });
  await screen.findByLabelText(stats(0, 0));
  const [column] = screen.getByTestId('room-screen').children;
  expect(typeof column).not.toBe('string');
  expect(StyleSheet.flatten(styleOf(column))).toMatchObject({
    width: 480,
    height: 671,
  });
});

test('병이 막 찼으면 빈 병과 가득 찬 병 수를 보인다', async () => {
  serve(16);
  await renderRoom();
  expect(await screen.findByLabelText(stats(0, 1))).toBeOnTheScreen();
  expect(screen.getByText('0/16')).toBeOnTheScreen();
});

test('탭으로 다시 오면 다시 받아 늘어난 별을 보인다', async () => {
  const calls = serve(3, 4);
  await renderRoom();
  expect(await screen.findByLabelText(stats(3, 0))).toBeOnTheScreen();

  mockFocused = false;
  await screen.rerender(room());
  mockFocused = true;
  await screen.rerender(room());
  expect(await screen.findByLabelText(stats(4, 0))).toBeOnTheScreen();
  expect(calls).toHaveLength(2);
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
  serve([500], 2);
  await renderRoom();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' })),
  );
  expect(await screen.findByLabelText(stats(2, 0))).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('상태 표시를 누르면 보유 별과 별빛 유리병 설명을 띄우고, 설명이나 그 밖 어디를 눌러도 닫는다', async () => {
  serve(0);
  await renderRoom();
  // 설정은 하단 탭으로 옮겨 위 줄에 톱니바퀴가 없다
  expect(screen.queryByRole('button', { name: '설정' })).toBeNull();
  await fireEvent.press(
    await screen.findByRole('button', { name: stats(0, 0) }),
  );
  expect(screen.getByText(/아이템을 사면/)).toBeOnTheScreen();
  // 보유 별은 그날 체크로 받고 하루에 받는 수에 상한이 있으며(shared DAILY_STAR_CAP), 마이너스가 될 수 있다
  expect(screen.getByText(/그날/)).toBeOnTheScreen();
  expect(screen.getByText(/하루 최대 10개/)).toBeOnTheScreen();
  expect(screen.getByText(/마이너스/)).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole('button', { name: '보유 별과 별빛 유리병 설명 닫기' }),
  );
  expect(screen.queryByText(/아이템을 사면/)).toBeNull();
  expect(
    screen.queryByTestId('help-backdrop', { includeHiddenElements: true }),
  ).toBeNull();

  // 말풍선 밖(화면 전체에 깐 투명한 판)을 눌러도 닫힌다. 판은 화면 읽기 프로그램에서 뺀다
  await fireEvent.press(screen.getByRole('button', { name: stats(0, 0) }));
  await fireEvent.press(
    screen.getByTestId('help-backdrop', { includeHiddenElements: true }),
  );
  expect(screen.queryByText(/아이템을 사면/)).toBeNull();
});

test('보유 별이 모자라면 마이너스로 보이고 화면 읽기에는 「마이너스」로 읽히며, 벽지·바닥 창도 같다', async () => {
  // 별 3개로 벽지를 산 뒤 별을 준 체크 하나를 취소했다
  await seen(2);
  mockApi((method, path) => {
    if (path === '/me/room')
      return [
        200,
        {
          stars: 2,
          items: [],
          balance: -1,
          unlocks: [{ part: 'wall', name: 'mint' }],
        },
      ];
    if (path === '/me/items') return [200, { items: [] }];
    return [204, undefined];
  });
  await renderRoom();
  expect(
    await screen.findByRole('button', {
      name: '보유 별 마이너스 1개, 별빛 유리병 2개 / 16개, 가득 찬 유리병 0개',
    }),
  ).toBeOnTheScreen();
  expect(screen.getByText('-1')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '방 꾸미기' }));
  await fireEvent.press(screen.getByRole('button', { name: /벽지·바닥/ }));
  expect(screen.getByLabelText('보유 별 마이너스 1개')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: '바닥' }));
  await fireEvent.press(screen.getByRole('radio', { name: '월넛, 별 3개' }));
  expect(screen.getByText('별이 4개 모자라요')).toBeOnTheScreen();
});

test('보유 별이 1,000을 넘으면 상태 알약에는 K로 줄여 보이고, 화면 읽기에는 정확한 수로 읽힌다', async () => {
  await seen(16);
  mockApi((method, path) =>
    path === '/me/room'
      ? [200, { stars: 16, items: [], balance: 12_345 }]
      : [200, { items: [] }],
  );
  await renderRoom();
  expect(
    await screen.findByRole('button', {
      name: '보유 별 12345개, 별빛 유리병 0개 / 16개, 가득 찬 유리병 1개',
    }),
  ).toBeOnTheScreen();
  expect(screen.getByText('12K')).toBeOnTheScreen();
});

test('위 줄 아래 오른쪽 「방명록」 버튼으로 내 방명록을 연다', async () => {
  serve(0);
  await renderRoom();
  await fireEvent.press(await screen.findByRole('button', { name: '방명록' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/guestbook');
});

// 새로 모은 별이 없고 news로 새 소식 여부를 차례로 답하는 방(별이 떨어지거나 펫이 말하지 않는다)
async function newsRoom(...replies: boolean[]) {
  await seen(3);
  const calls = mockApi(() => [
    200,
    {
      stars: 3,
      items: [],
      news: replies.length > 1 ? replies.shift() : replies[0],
    },
  ]);
  await renderRoom();
  return calls;
}

test('본 적 없는 소식이 있으면 소식 버튼에 빨간 점이 뜨고, 소식 화면을 보고 돌아오면 다시 받아 점이 사라진다', async () => {
  const calls = await newsRoom(true, false);

  await fireEvent.press(
    await screen.findByRole('button', { name: '소식, 새 소식 있음' }),
  );
  expect(screen.getByTestId('news-dot')).toBeOnTheScreen();
  expect(mockRouter.push).toHaveBeenCalledWith('/news');

  mockFocused = false;
  await screen.rerender(room());
  mockFocused = true;
  await screen.rerender(room());
  expect(await screen.findByRole('button', { name: '소식' })).toBeOnTheScreen();
  expect(screen.queryByTestId('news-dot')).toBeNull();
  expect(calls).toHaveLength(2);
});

test('새 소식이 없으면 소식 버튼에 점이 없다', async () => {
  await newsRoom(false);
  expect(await screen.findByRole('button', { name: '소식' })).toBeOnTheScreen();
  expect(screen.queryByTestId('news-dot')).toBeNull();
});

// 새로 모은 별과 새 소식이 없고 guestbook으로 새 방명록 글 여부를 차례로 답하는 방
async function guestbookRoom(...replies: boolean[]) {
  await seen(3);
  const calls = mockApi(() => [
    200,
    {
      stars: 3,
      items: [],
      news: false,
      guestbook: replies.length > 1 ? replies.shift() : replies[0],
    },
  ]);
  await renderRoom();
  return calls;
}

test('본 적 없는 방명록 글이 있으면 「방명록」 버튼에만 빨간 점이 뜨고, 내 방명록을 보고 돌아오면 다시 받아 점이 사라진다', async () => {
  const calls = await guestbookRoom(true, false);

  await fireEvent.press(
    await screen.findByRole('button', { name: '방명록, 새 글 있음' }),
  );
  expect(screen.getByTestId('guestbook-dot')).toBeOnTheScreen();
  expect(screen.queryByTestId('news-dot')).toBeNull();
  expect(mockRouter.push).toHaveBeenCalledWith('/guestbook');

  mockFocused = false;
  await screen.rerender(room());
  mockFocused = true;
  await screen.rerender(room());
  expect(
    await screen.findByRole('button', { name: '방명록' }),
  ).toBeOnTheScreen();
  expect(screen.queryByTestId('guestbook-dot')).toBeNull();
  expect(calls).toHaveLength(2);
});

test('받은 방에 본 적 없는 친구 소식이 있으면 「친구」 탭 아이콘의 점을 켜고, 탭으로 다시 와서 받은 방에 없으면 끈다', async () => {
  await seen(3);
  const replies = [true, false];
  const calls = mockApi(() => [
    200,
    {
      stars: 3,
      items: [],
      news: false,
      guestbook: false,
      friends: replies.length > 1 ? replies.shift() : replies[0],
    },
  ]);
  await renderRoom();
  expect(await screen.findByText('친구 소식 있음')).toBeOnTheScreen();

  mockFocused = false;
  await screen.rerender(room());
  mockFocused = true;
  await screen.rerender(room());
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(screen.queryByText('친구 소식 있음')).toBeNull();
});

test('새 방명록 글이 없으면 「방명록」 버튼에 점이 없다', async () => {
  await guestbookRoom(false);
  expect(
    await screen.findByRole('button', { name: '방명록' }),
  ).toBeOnTheScreen();
  expect(screen.queryByTestId('guestbook-dot')).toBeNull();
});

describe('꾸미기', () => {
  test('꾸미기 상태로 다른 탭에 가면 끝내고, 「모은 물건」 화면에 다녀오면 그대로 둔다', async () => {
    mockApi((method, path) =>
      path === '/me/room'
        ? [200, { stars: 0, items: [] }]
        : [200, { items: [] }],
    );
    await renderRoom();
    await fireEvent.press(
      await screen.findByRole('button', { name: '방 꾸미기' }),
    );
    const done = () => screen.queryByRole('button', { name: /완료/ });
    expect(done()).toBeOnTheScreen();
    const visit = async (pathname: string) => {
      mockFocused = false;
      mockPathname = pathname;
      await screen.rerender(room());
      mockFocused = true;
      mockPathname = '/';
      await screen.rerender(room());
    };

    await visit('/items');
    expect(done()).toBeOnTheScreen();

    await visit('/todos');
    expect(done()).toBeNull();
    expect(screen.getByRole('button', { name: '방 꾸미기' })).toBeOnTheScreen();
  });

  test('벽지·바닥 창에서 아이템을 입혀 보고 별로 사며, 닫으면 산 것만 저장하고 사지 않은 것은 되돌린다', async () => {
    const calls = mockApi((method, path) => {
      if (path === '/me/room') return [200, { stars: 10, items: [] }];
      if (path === '/me/items') return [200, { items: [] }];
      return [204, undefined];
    });
    await renderRoom();
    await fireEvent.press(
      await screen.findByRole('button', { name: '방 꾸미기' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: /벽지·바닥/ }));
    expect(screen.getByLabelText('보유 별 10개')).toBeOnTheScreen();

    // 사지 않은 민트 벽지를 입혀 보고 별 3개로 산다
    await fireEvent.press(screen.getByRole('radio', { name: '민트, 별 3개' }));
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: '민트 별 3개로 구매하기' }),
      ),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({
        method: 'POST',
        path: '/me/room-style/unlocks',
        body: { part: 'wall', name: 'mint' },
      }),
    );
    expect(screen.getByLabelText('보유 별 7개')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '민트' })).toBeChecked();

    // 사지 않은 월넛 바닥도 입혀 본 뒤 닫으면 산 벽지만 저장한다
    await fireEvent.press(screen.getByRole('tab', { name: '바닥' }));
    await fireEvent.press(screen.getByRole('radio', { name: '월넛, 별 3개' }));
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '닫기' })),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({
        method: 'PUT',
        path: '/me/room-style',
        body: { ...DEFAULT_ROOM_STYLE, wall: 'mint' },
      }),
    );
    expect(mockRoomBackground).toHaveBeenLastCalledWith(
      expect.anything(),
      0,
      [],
      { ...DEFAULT_ROOM_STYLE, wall: 'mint' },
    );
  });

  test('별이 모자라면 구매하기를 누를 수 없고 모자란 수를 알린다', async () => {
    mockApi((_method, path) => {
      if (path === '/me/room') return [200, { stars: 1, items: [] }];
      if (path === '/me/items') return [200, { items: [] }];
      return [204, undefined];
    });
    await renderRoom();
    await fireEvent.press(
      await screen.findByRole('button', { name: '방 꾸미기' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: /벽지·바닥/ }));
    await fireEvent.press(screen.getByRole('radio', { name: '버터, 별 3개' }));
    expect(screen.getByText('별이 2개 모자라요')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '버터 별 3개로 구매하기' }),
    ).toBeDisabled();
  });

  // 화분 칸 1에 「물 마시기」가 놓여 있고, 「스트레칭」 화분과 「그림 그리기」 액자는 모아만 두었다
  const ITEMS = [
    {
      id: 11,
      title: '물 마시기',
      kind: 'pot',
      slot: 0,
      days: 15,
      deleted: false,
    },
    {
      id: 12,
      title: '스트레칭',
      kind: 'pot',
      slot: null,
      days: 2,
      deleted: false,
    },
  ];

  // 방·모은 물건·놓기 요청에 답하는 가짜 서버. 놓기는 put 상태 코드로 답한다
  function serveRoom(put = 204) {
    return mockApi((method, path) => {
      if (method === 'PUT') return [put, put === 204 ? undefined : {}];
      if (path === '/me/items') return [200, { items: ITEMS }];
      return [200, { stars: 3, items: [{ kind: 'pot', slot: 0, days: 15 }] }];
    });
  }

  const requests = (calls: { method: string; path: string }[]) =>
    calls.map(({ method, path }) => `${method} ${path}`);

  async function startEditing() {
    await renderRoom();
    await fireEvent.press(
      await screen.findByRole('button', { name: '방 꾸미기' }),
    );
    await screen.findByRole('button', { name: '화분 칸 1, 물 마시기' });
  }

  test('꾸미기를 누르면 여섯 칸을 누를 수 있고 위 버튼이 모은 물건·완료로 바뀌며, 완료로 돌아온다', async () => {
    const calls = serveRoom();
    await startEditing();
    // 칸 누르기와 섞이지 않게 펫은 누를 수 없다
    expect(screen.queryByRole('button', { name: '콩이 쓰다듬기' })).toBeNull();

    for (const name of [
      '화분 칸 2, 빈 칸',
      '액자 칸, 빈 칸',
      '책장 칸, 빈 칸',
      '운동화 칸, 빈 칸',
      '편지함 칸, 빈 칸',
    ])
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    expect(screen.queryByLabelText(stats(3, 0))).toBeNull();
    expect(screen.queryByRole('button', { name: '설정' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^소식/ })).toBeNull();
    // 칸을 가리지 않게 방명록 버튼도 뺀다
    expect(screen.queryByRole('button', { name: '방명록' })).toBeNull();
    expect(requests(calls)).toEqual(['GET /me/room', 'GET /me/items']);

    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    expect(screen.queryByTestId('slot-pot-0')).toBeNull();
    expect(screen.getByLabelText(stats(3, 0))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '방 꾸미기' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '방명록' })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '콩이 쓰다듬기' }),
    ).toBeOnTheScreen();
  });

  test('빈 칸을 누르면 그 종류 물건을 고르는 창이 뜨고, 고르면 그 칸에 놓고 방과 모은 물건을 다시 받는다', async () => {
    const calls = serveRoom();
    await startEditing();
    await fireEvent.press(
      screen.getByRole('button', { name: '화분 칸 2, 빈 칸' }),
    );

    expect(screen.getByRole('header', { name: '화분 칸 2' })).toBeOnTheScreen();
    // 다른 칸에 놓인 물건은 그 칸 이름을 붙인다. 빈 칸이라 비워 두기는 없다
    expect(
      screen.getByRole('button', { name: '물 마시기, 화분 칸 1' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('키운 날 15일(15일 더 하면 자라요)'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '비워 두기' })).toBeNull();

    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '스트레칭' })),
    );
    expect(requests(calls).slice(2)).toEqual([
      'PUT /me/items/12/slot',
      'GET /me/room',
      'GET /me/items',
    ]);
    expect(calls[2].body).toEqual({ slot: 1 });
    expect(screen.queryByRole('header', { name: '화분 칸 2' })).toBeNull();
  });

  test('놓인 칸을 누르면 그 물건은 「이 칸」으로 고를 수 없고, 비워 둘 수 있다', async () => {
    const calls = serveRoom();
    await startEditing();
    await fireEvent.press(
      screen.getByRole('button', { name: '화분 칸 1, 물 마시기' }),
    );

    const here = screen.getByRole('button', { name: '물 마시기, 이 칸' });
    expect(here).toBeDisabled();
    expect(here).toBeSelected();
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '비워 두기' })),
    );
    expect(requests(calls)[2]).toBe('PUT /me/items/11/slot');
    expect(calls[2].body).toEqual({ slot: null });
  });

  test('모은 물건이 없는 종류의 칸은 안내하고, 놓지 못하면 창에 알린다', async () => {
    serveRoom(500);
    await startEditing();
    await fireEvent.press(
      screen.getByRole('button', { name: '액자 칸, 빈 칸' }),
    );
    expect(
      screen.getByText(
        '아직 이 칸에 놓을 물건이 없어요. 반복 할 일을 만들 때 키울 물건으로 고르면 여기에 놓을 수 있어요.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('header', { name: '액자 칸' })).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: '화분 칸 2, 빈 칸' }),
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '스트레칭' })),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
    );
    expect(screen.getByRole('header', { name: '화분 칸 2' })).toBeOnTheScreen();
  });

  test('모은 물건 버튼으로 모은 물건 화면을 열고, 돌아오면 꾸미기 상태 그대로 다시 받는다', async () => {
    const calls = serveRoom();
    await startEditing();
    await fireEvent.press(screen.getByRole('button', { name: '모은 물건' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/items');

    mockFocused = false;
    await screen.rerender(room());
    mockFocused = true;
    await screen.rerender(room());
    await screen.findByRole('button', { name: '완료' });
    expect(requests(calls)).toEqual([
      'GET /me/room',
      'GET /me/items',
      'GET /me/room',
      'GET /me/items',
    ]);
  });
});

describe('움직임', () => {
  beforeEach(() => jest.useFakeTimers());
  // 가짜 타이머가 켜진 채로 화면을 내려 움직임 타이머를 정리한 뒤 실제 타이머로 돌아간다.
  // 실제 타이머로 먼저 돌아가면 다른 테스트 파일 뒤에 같은 프로세스에서 돌 때 자동 정리가 멈추기도 했다
  afterEach(async () => {
    await screen.unmount();
    jest.useRealTimers();
  });

  // 겹쳐 둔 장 가운데 보이는 장의 번호
  function shown(testID: string): number {
    const visible = screen
      .getByTestId(testID)
      .children.flatMap((frame, n) =>
        StyleSheet.flatten(styleOf(frame))?.opacity === 0 ? [] : [n],
      );
    expect(visible).toHaveLength(1);
    return visible[0];
  }
  const left = (testID: string): number =>
    StyleSheet.flatten(styleOf(screen.getByTestId(testID)))?.left as number;
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  const top = (testID: string): number =>
    StyleSheet.flatten(styleOf(screen.getByTestId(testID)))?.top as number;

  // 새로 모은 별이 없는 방(별이 떨어지거나 펫이 빈 병을 알리지 않는다)
  async function quiet() {
    await seen(3);
    serve(3);
    await renderRoom();
    await screen.findByLabelText(stats(3, 0));
  }

  async function lively() {
    mockReduce = false;
    await quiet();
  }

  // 사람 장 번호: 0 뜬 눈, 1 감은 눈, 2·3 왼쪽으로 돌린 고개, 4·5 오른쪽으로 돌린 고개, 6 웃는 얼굴
  test('사람은 숨쉬지 않고 깜빡이고, 가끔 웃고, 쉬는 펫을 흘깃 본다', async () => {
    await lively();
    expect(screen.getByTestId('room-person').children).toHaveLength(7);
    expect(shown('room-person')).toBe(0);
    await wait(3600);
    expect(shown('room-person')).toBe(1);
    await wait(150);
    expect(shown('room-person')).toBe(0);
    // 5.8초에 오른쪽에서 쉬는 펫을 1.2초 흘깃 본다(7초에 펫이 걷기 시작하면 걷는 펫을 따라본다)
    await wait(5800 - 3750);
    expect(shown('room-person')).toBe(4);
    await wait(1199);
    expect(shown('room-person')).toBe(4);
    // 9초마다 1.6초 웃는다(7.4초, 16.4초). 웃는 얼굴은 펫을 따라보는 것보다 앞선다
    await wait(7400 - 6999);
    expect(shown('room-person')).toBe(6);
    await wait(1600);
    expect(shown('room-person')).not.toBe(6);
    await wait(16400 - 9000);
    expect(shown('room-person')).toBe(6);
  });

  test('펫은 쉬다가 다른 자리로 콩콩 뛰어가고, 사람은 고개를 돌려 따라보다가 펫이 오면 웃으며 콩콩 뛴다', async () => {
    await lively();
    const start = left('room-pet');
    const ground = top('room-person');

    // 펫은 처음 자리(사람 오른쪽)에 7초 머문다
    await wait(7000 - 1);
    expect(left('room-pet')).toBe(start);
    // 첫 걸음은 뛰어오른 장(4), 둘째 걸음은 내려선 장(0)이고 왼쪽으로 간다. 사람은 펫이 있는 오른쪽을 본다
    await wait(1);
    expect(shown('room-pet')).toBe(4);
    const first = left('room-pet');
    expect(first).toBeLessThan(start);
    expect(shown('room-person')).toBe(4);
    await wait(130);
    expect(shown('room-pet')).toBe(0);
    expect(left('room-pet')).toBeLessThan(first);
    // 11걸음째에 펫이 사람 가운데를 지나면 사람이 왼쪽을 본다. 7.4~9초는 웃는 때라 그 뒤인 17걸음째에 본다
    await wait(130 * 15);
    expect(shown('room-person')).toBe(2);

    // 21걸음 뒤 왼쪽 자리에 닿으면 사람이 웃으며 위·아래·위·아래 콩콩 뛰고 머리 위에 하트가 뜬다
    expect(screen.queryByTestId('room-heart')).toBeNull();
    await wait(130 * 5);
    expect(shown('room-person')).toBe(6);
    expect(screen.getByTestId('room-heart')).toBeOnTheScreen();
    expect(top('room-person')).toBeLessThan(ground);
    await wait(175);
    expect(top('room-person')).toBe(ground);
    await wait(175);
    expect(top('room-person')).toBeLessThan(ground);
    await wait(175);
    expect(top('room-person')).toBe(ground);
    expect(shown('room-person')).toBe(6);
    // 하트는 웃는 1.6초 동안 떠 있다
    expect(screen.getByTestId('room-heart')).toBeOnTheScreen();
    await wait(1075);
    expect(screen.queryByTestId('room-heart')).toBeNull();

    // 왼쪽 자리에서 7초 쉬고 다시 오른쪽으로 간다
    const end = left('room-pet');
    expect(end).toBeLessThan(first);
    await wait(5000 - 1075);
    expect(left('room-pet')).toBe(end);
    await wait(7000);
    expect(left('room-pet')).toBe(start);
  });

  test('창밖 별은 1.5초마다 하나씩 0.5 → 1 → 0.5로 반짝였다 꺼지고, 9초마다 다시 반짝인다', async () => {
    mockReduce = false;
    serve(0);
    await renderRoom();
    await screen.findByLabelText(stats(0, 0));
    const levels = () =>
      screen
        .getAllByTestId('room-twinkle')
        .map((star) => StyleSheet.flatten(styleOf(star))?.opacity);

    expect(levels()).toEqual([0, 0, 0, 0, 0, 0]);
    await wait(500);
    expect(levels()).toEqual([0.5, 0, 0, 0, 0, 0]);
    await wait(120);
    expect(levels()).toEqual([1, 0, 0, 0, 0, 0]);
    await wait(240);
    expect(levels()).toEqual([0.5, 0, 0, 0, 0, 0]);
    await wait(120);
    expect(levels()).toEqual([0, 0, 0, 0, 0, 0]);
    await wait(2000 - 980);
    expect(levels()).toEqual([0, 0.5, 0, 0, 0, 0]);
    await wait(9500 - 2000);
    expect(levels()).toEqual([0.5, 0, 0, 0, 0, 0]);
  });

  describe('펫 누르기', () => {
    // 동작·말은 Math.random으로 고른다. 동작은 폴짝·하트·같이 콩콩·졸기 차례다
    let random: jest.SpyInstance<number, []>;
    beforeEach(() => {
      random = jest.spyOn(Math, 'random').mockReturnValue(0);
    });
    afterEach(() => random.mockRestore());
    const petButton = () =>
      screen.getByRole('button', { name: '콩이 쓰다듬기' });

    // 펫 장 번호: 0~3 쉬는 장, 4 뛰어오른 장, 5 웃는 얼굴, 6 웃으며 뛰어오른 장, 7 조는 얼굴(zzz)
    test('펫을 누르면 말풍선으로 한마디 하며 두 번 폴짝 뛰고, 사람은 펫을 보고, 반응하는 동안 누른 것은 무시한다', async () => {
      await lively();
      await fireEvent.press(petButton());

      expect(screen.getByLabelText('콩이, 불렀어?')).toBeOnTheScreen();
      expect(shown('room-pet')).toBe(6);
      expect(shown('room-person')).toBe(4);
      await wait(175);
      expect(shown('room-pet')).toBe(5);
      await wait(175);
      expect(shown('room-pet')).toBe(6);
      await wait(175);
      expect(shown('room-pet')).toBe(5);

      await fireEvent.press(petButton());
      expect(screen.getByLabelText('콩이, 불렀어?')).toBeOnTheScreen();
      expect(random).toHaveBeenCalledTimes(2);
      // 말풍선은 2.6초 떠 있다
      await wait(2600 - 525 - 1);
      expect(screen.getByTestId('pet-bubble')).toBeOnTheScreen();
      await wait(1);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      expect(shown('room-pet')).toBeLessThan(4);
    });

    test('말풍선은 잰 뒤 펫 위에서 사람 반대쪽(오른쪽)으로 펼치고, 꼬리가 펫을 가리킨다', async () => {
      await lively();
      await fireEvent.press(petButton());
      const bubble = screen.getByTestId('pet-bubble');
      // 재기 전에는 숨긴다
      expect(StyleSheet.flatten(styleOf(bubble))?.opacity).toBe(0);
      await fireEvent(bubble, 'layout', {
        nativeEvent: { layout: { width: 120, height: 58 } },
      });

      const style = StyleSheet.flatten(
        styleOf(screen.getByTestId('pet-bubble')),
      );
      expect(style?.opacity).toBeUndefined();
      // 390dp 화면은 칸이 3dp다. 사람이 보이는 오른쪽 끝(머리카락)보다 오른쪽에서 시작하고 화면 안에 있다
      const person = avatarPerson(mockAvatar, 'default', 0);
      const personRight = Math.max(
        ...person.map((row) => row.findLastIndex((c) => c !== null) + 1),
      );
      expect(style?.left).toBeGreaterThan(
        left('room-person') + personRight * 3,
      );
      expect(style?.left).toBeGreaterThan(left('room-pet'));
      expect((style?.left as number) + 120).toBeLessThanOrEqual(390);
      expect((style?.top as number) + 58).toBeLessThan(top('room-pet'));
    });

    test('반응하는 동안 펫은 걷지 않고, 끝나면 그 자리에서 다시 7초 쉰다', async () => {
      await lively();
      const start = left('room-pet');
      await wait(5000);
      await fireEvent.press(petButton());
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();

      await wait(7000 - 1);
      expect(left('room-pet')).toBe(start);
      await wait(1);
      expect(left('room-pet')).toBeLessThan(start);
      // 걷는 동안에는 눌러도 반응하지 않는다
      await fireEvent.press(petButton());
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('졸기를 고르면 zzz로 졸다가 1.4초 뒤 깜짝 뛰어 깨면서 말한다', async () => {
      random.mockReturnValue(0.99);
      await lively();
      await fireEvent.press(petButton());

      expect(shown('room-pet')).toBe(7);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      await wait(1400);
      expect(shown('room-pet')).toBe(4);
      expect(screen.getByLabelText('콩이, 깜빡 잠들었네')).toBeOnTheScreen();
      await wait(200);
      expect(shown('room-pet')).toBe(5);
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('하트를 고르면 펫 머리 위에 하트가 뜨고, 같이 콩콩을 고르면 사람도 웃으며 콩콩 뛰고, 바로 앞 동작·말은 다시 고르지 않는다', async () => {
      await lively();
      random.mockReturnValueOnce(0.3).mockReturnValueOnce(0);
      await fireEvent.press(petButton());
      expect(screen.getByTestId('pet-heart')).toBeOnTheScreen();
      expect(screen.queryByTestId('room-heart')).toBeNull();
      expect(shown('room-pet')).toBe(5);
      expect(screen.getByLabelText('콩이, 불렀어?')).toBeOnTheScreen();
      await wait(2600);
      expect(screen.queryByTestId('pet-heart')).toBeNull();

      // 하트를 빼면 폴짝·같이 콩콩·졸기가 남고, 「불렀어?」를 빼면 「히히, 간지러워!」가 처음이다
      random.mockReturnValueOnce(0.5).mockReturnValueOnce(0);
      await fireEvent.press(petButton());
      expect(screen.getByTestId('room-heart')).toBeOnTheScreen();
      expect(shown('room-person')).toBe(6);
      expect(shown('room-pet')).toBe(6);
      expect(screen.getByLabelText('콩이, 히히, 간지러워!')).toBeOnTheScreen();
      expect(screen.queryByTestId('pet-heart')).toBeNull();
    });

    test('동작 줄이기를 켜면 펫을 눌러도 움직이지 않고 웃는 얼굴로 말만 한다', async () => {
      random.mockReturnValue(0.99);
      await quiet();
      await fireEvent.press(petButton());

      // 졸기를 골라도 졸지 않고 펫을 누를 때 하는 말을 한다
      expect(shown('room-pet')).toBe(5);
      expect(screen.getByLabelText('콩이, 오늘도 고마워')).toBeOnTheScreen();
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      expect(shown('room-pet')).toBe(0);
    });
  });

  describe('별 떨어뜨리기', () => {
    // 말은 Math.random으로 고른다(0이면 목록의 처음)
    let random: jest.SpyInstance<number, []>;
    beforeEach(() => {
      random = jest.spyOn(Math, 'random').mockReturnValue(0);
    });
    afterEach(() => random.mockRestore());
    const sparkles = () => screen.queryAllByTestId('pet-sparkle');
    // 유리병을 마지막으로 그린 인자(쌓인 별 수, 떨어지는 별 자리)
    const jar = () => mockStarJar.mock.lastCall;

    // 펫 장 번호 8은 반짝 눈, 사람 장 번호 6은 웃는 얼굴이다
    test('그동안 모은 별을 병목에서 하나씩 떨어뜨려 쌓고, 그동안 펫은 반짝 눈으로 보고 사람은 웃으며, 다 쌓이면 펫이 떨어진 별 수를 말한다', async () => {
      mockReduce = false;
      await seen(3);
      serve(5);
      await renderRoom();
      expect(await screen.findByLabelText(stats(3, 0))).toBeOnTheScreen();
      // 떨어뜨리기 전에 저장해서, 다른 탭에 다녀와도 다시 떨어지지 않는다
      expect(await AsyncStorage.getItem('seen-stars:7')).toBe('5');
      expect(shown('room-pet')).toBe(8);
      expect(sparkles()).toHaveLength(2);
      expect(shown('room-person')).toBe(6);
      expect(jar()).toEqual([3, undefined]);

      // 0.7초 뒤 네 번째 별이 병목에서 떨어지기 시작한다
      await wait(700);
      expect(jar()).toEqual([3, [8, 1]]);
      // 떨어지는 동안 펫을 눌러도 반응하지 않는다
      await fireEvent.press(
        screen.getByRole('button', { name: '콩이 쓰다듬기' }),
      );
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      // 0.05초마다 한 장씩 여덟 장 떨어진 뒤 쌓인다
      await wait(50 * 7);
      expect(screen.getByLabelText(stats(3, 0))).toBeOnTheScreen();
      await wait(50);
      expect(screen.getByLabelText(stats(4, 0))).toBeOnTheScreen();
      expect(jar()).toEqual([4, undefined]);

      // 0.15초 쉬고 다섯 번째 별이 떨어져 쌓인 뒤, 0.15초가 지나면 말한다
      await wait(150 + 50 * 8);
      expect(screen.getByLabelText(stats(5, 0))).toBeOnTheScreen();
      await wait(149);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      await wait(1);
      expect(screen.getByLabelText('콩이, 별 2개 들어왔어!')).toBeOnTheScreen();
      expect(shown('room-pet')).toBe(8);
      expect(sparkles()).toHaveLength(2);
      // 사람은 웃음을 멈추고 말하는 펫을 본다
      expect(shown('room-person')).toBe(4);
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      expect(sparkles()).toHaveLength(0);
      expect(shown('room-pet')).toBeLessThan(4);

      // 한 말은 탭을 바꿔 펫을 다시 그려도 다시 하지 않는다
      mockFocused = false;
      await screen.rerender(room());
      mockFocused = true;
      await screen.rerender(room());
      await act(async () => {});
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('반짝이 둘은 거의 켜져 있다가 하나씩 잠깐 꺼진다', async () => {
      mockReduce = false;
      await seen(3);
      serve(5);
      await renderRoom();
      await screen.findByLabelText(stats(3, 0));
      const lit = () =>
        sparkles().map(
          (spark) => StyleSheet.flatten(styleOf(spark))?.opacity !== 0,
        );
      expect(lit()).toEqual([true, true]);
      await wait(450);
      expect(lit()).toEqual([false, true]);
      await wait(150);
      expect(lit()).toEqual([true, true]);
      await wait(450);
      expect(lit()).toEqual([true, false]);
    });

    test('병이 가득 차면 가득 찬 병을 잠깐 보인 뒤 선반의 작은 병으로 옮기고 새 병에 나머지를 떨어뜨리며, 병이 찼다고 말한다', async () => {
      mockReduce = false;
      await seen(15);
      serve(17);
      await renderRoom();
      expect(await screen.findByLabelText(stats(15, 0))).toBeOnTheScreen();
      // 16번째 별은 세 장 떨어져 쌓이고, 가득 찬 병을 0.9초 보인다
      await wait(700 + 50 * 3);
      expect(screen.getByLabelText(stats(16, 0))).toBeOnTheScreen();
      expect(jar()).toEqual([16]);
      expect(mockRoomBackground).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        [],
        DEFAULT_ROOM_STYLE,
      );
      await wait(899);
      expect(screen.getByLabelText(stats(16, 0))).toBeOnTheScreen();
      await wait(1);
      expect(screen.getByLabelText(stats(0, 1))).toBeOnTheScreen();
      expect(mockRoomBackground).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        [],
        DEFAULT_ROOM_STYLE,
      );
      // 17번째 별이 새 병 바닥에 아홉 장 떨어져 쌓이고, 병이 찼다고 말한다
      await wait(150 + 50 * 9);
      expect(screen.getByLabelText(stats(1, 1))).toBeOnTheScreen();
      await wait(150);
      expect(
        screen.getByLabelText('콩이, 유리병 하나가 가득 찼어!'),
      ).toBeOnTheScreen();
    });

    test('동작 줄이기를 켜면 떨어뜨리지 않고 다 쌓인 병을 보이며 반짝 눈으로 말한다', async () => {
      await seen(3);
      serve(5);
      await renderRoom();
      expect(await screen.findByLabelText(stats(5, 0))).toBeOnTheScreen();
      expect(screen.getByLabelText('콩이, 별 2개 들어왔어!')).toBeOnTheScreen();
      expect(shown('room-pet')).toBe(8);
      expect(sparkles()).toHaveLength(2);
      expect(mockStarJar.mock.calls.some(([, fall]) => fall)).toBe(false);
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('별이 줄었으면 떨어뜨리지 않고 지금 수로 맞추고, 본 적이 없으면 지금 병에 든 별만 떨어뜨린다', async () => {
      mockReduce = false;
      await seen(9);
      serve(4, 37);
      await renderRoom();
      expect(await screen.findByLabelText(stats(4, 0))).toBeOnTheScreen();
      expect(shown('room-pet')).toBeLessThan(4);
      expect(await AsyncStorage.getItem('seen-stars:7')).toBe('4');
      await wait(5000);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();

      // 다시 깐 앱처럼 저장한 값이 없으면 가득 찬 병 둘은 그대로 두고 지금 병의 별 다섯을 떨어뜨린다
      await AsyncStorage.clear();
      mockFocused = false;
      await screen.rerender(room());
      mockFocused = true;
      await screen.rerender(room());
      expect(await screen.findByLabelText(stats(0, 2))).toBeOnTheScreen();
      expect(shown('room-pet')).toBe(8);
      await wait(10000);
      expect(screen.getByLabelText(stats(5, 2))).toBeOnTheScreen();
      expect(screen.getByLabelText('콩이, 별 5개 들어왔어!')).toBeOnTheScreen();
    });

    test('떨어지는 중에 다른 탭으로 가면 멈추고 다 쌓인 병을 보이며, 돌아와도 다시 떨어뜨리지 않는다', async () => {
      mockReduce = false;
      await seen(3);
      const calls = serve(5);
      await renderRoom();
      await screen.findByLabelText(stats(3, 0));
      await wait(800);
      mockFocused = false;
      await screen.rerender(room());
      expect(screen.getByLabelText(stats(5, 0))).toBeOnTheScreen();
      await wait(5000);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();

      mockFocused = true;
      await screen.rerender(room());
      await act(async () => {});
      expect(calls).toHaveLength(2);
      expect(screen.getByLabelText(stats(5, 0))).toBeOnTheScreen();
      expect(shown('room-pet')).toBeLessThan(4);
      await wait(5000);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('별이 없으면 탭으로 올 때마다 펫이 별을 모으는 방법을 한 번 알리고, 꾸미기에서 물건을 놓아 다시 받을 때는 알리지 않는다', async () => {
      const calls = mockApi((method, path) => {
        if (method === 'PUT') return [204];
        if (path === '/me/items')
          return [
            200,
            {
              items: [
                {
                  id: 12,
                  title: '스트레칭',
                  kind: 'pot',
                  slot: null,
                  days: 2,
                  deleted: false,
                },
              ],
            },
          ];
        return [200, { stars: 0, items: [] }];
      });
      mockReduce = false;
      await renderRoom();
      expect(
        await screen.findByLabelText(
          '콩이, 오늘 할 일을 끝내면 저 유리병에 별이 들어와!',
        ),
      ).toBeOnTheScreen();
      // 뛰지 않고 웃는 얼굴로 말한다
      expect(shown('room-pet')).toBe(5);
      expect(sparkles()).toHaveLength(0);
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();

      await fireEvent.press(screen.getByRole('button', { name: '방 꾸미기' }));
      await fireEvent.press(
        await screen.findByRole('button', { name: '화분 칸 1, 빈 칸' }),
      );
      await act(() =>
        fireEvent.press(screen.getByRole('button', { name: '스트레칭' })),
      );
      expect(calls.filter(({ path }) => path === '/me/room')).toHaveLength(2);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: '완료' }));

      // 탭으로 다시 오면 다시 알리고, 바로 앞 말은 고르지 않는다
      mockFocused = false;
      await screen.rerender(room());
      mockFocused = true;
      await screen.rerender(room());
      expect(
        await screen.findByLabelText(
          '콩이, 할 일 하나에 별 하나! 같이 모아 보자',
        ),
      ).toBeOnTheScreen();
    });

    test('탭으로 돌아오면 새로 받은 방으로 정해서, 그 사이 「오늘」에서 모은 별은 빈 병 안내 없이 떨어뜨린다', async () => {
      const calls = serve(0, 1);
      await renderRoom();
      await screen.findByLabelText(
        '콩이, 오늘 할 일을 끝내면 저 유리병에 별이 들어와!',
      );
      await wait(2600);

      mockFocused = false;
      await screen.rerender(room());
      mockFocused = true;
      await screen.rerender(room());
      expect(
        await screen.findByLabelText('콩이, 별 하나 들어왔어!'),
      ).toBeOnTheScreen();
      expect(calls).toHaveLength(2);
      expect(screen.queryByLabelText(/할 일을 끝내면|할 일 하나에/)).toBeNull();
    });
  });

  describe('펫 이름', () => {
    // 말은 Math.random으로 고른다(0이면 목록의 처음). 콩이(강아지)는 아직 이름을 묻지 않았다
    let random: jest.SpyInstance<number, []>;
    beforeEach(() => {
      random = jest.spyOn(Math, 'random').mockReturnValue(0);
      mockPetNames = {};
    });
    afterEach(() => random.mockRestore());
    const ASK = '콩이, 나는 콩이야! 다른 이름으로 불러 줄래?';
    const EMPTY = /할 일을 끝내면|할 일 하나에/;
    const sparkles = () => screen.queryAllByTestId('pet-sparkle');
    const nameInput = () => screen.queryByLabelText('펫 이름');
    const press = (name: string) =>
      act(() => fireEvent.press(screen.getByRole('button', { name })));

    // 펫 장 번호 8은 반짝 눈이다
    test('이름을 묻지 않은 펫은 빈 병 안내 대신 반짝 눈으로 이름을 묻고, 누를 때까지 걷지 않고 기다린다', async () => {
      mockReduce = false;
      serve(0);
      await renderRoom();
      expect(
        await screen.findByRole('button', { name: ASK }),
      ).toBeOnTheScreen();
      expect(shown('room-pet')).toBe(8);
      expect(sparkles()).toHaveLength(2);
      const start = left('room-pet');
      await wait(60000);
      expect(screen.getByRole('button', { name: ASK })).toBeOnTheScreen();
      expect(left('room-pet')).toBe(start);
      expect(screen.queryByLabelText(EMPTY)).toBeNull();
    });

    test('말풍선을 눌러 새 이름을 지어 주면 저장하고, 새 이름으로 고맙다고 한 뒤 빈 병 안내를 한다', async () => {
      mockReduce = false;
      serve(0);
      await renderRoom();
      await act(async () =>
        fireEvent.press(await screen.findByRole('button', { name: ASK })),
      );
      expect(
        screen.getByRole('header', { name: '콩이의 새 이름' }),
      ).toBeOnTheScreen();
      await fireEvent.changeText(nameInput()!, ' 나비 ');
      await press('이 이름으로 부를게');

      expect(mockSavePetName).toHaveBeenCalledWith('dog', '나비');
      expect(nameInput()).toBeNull();
      expect(screen.getByLabelText('나비, 새 이름 고마워!')).toBeOnTheScreen();
      expect(shown('room-pet')).toBe(5);
      await wait(2600);
      expect(
        screen.getByLabelText(
          '나비, 오늘 할 일을 끝내면 저 유리병에 별이 들어와!',
        ),
      ).toBeOnTheScreen();
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      expect(
        screen.getByRole('button', { name: '나비 쓰다듬기' }),
      ).toBeOnTheScreen();
    });

    test('묻는 동안 펫을 눌러도 이름 창이 열리고, 「그대로 둘래」를 고르면 기본 이름으로 저장하고 좋다고 한다', async () => {
      await quiet();
      await press('콩이 이름 짓기');
      expect(nameInput()).toBeOnTheScreen();
      await press('그대로 둘래');

      expect(mockSavePetName).toHaveBeenCalledWith('dog', null);
      expect(nameInput()).toBeNull();
      expect(
        screen.getByLabelText('콩이, 좋아, 지금 이름 그대로!'),
      ).toBeOnTheScreen();
      // 별이 있는 회원이라 빈 병 안내는 하지 않는다
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      await wait(5000);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('빈 이름이나 규칙에 맞지 않는 이름은 저장하지 않고, 답 없이 닫으면 다시 묻는 말풍선이 보이며 빈 병 안내는 미룬다', async () => {
      serve(0);
      await renderRoom();
      await act(async () =>
        fireEvent.press(await screen.findByRole('button', { name: ASK })),
      );
      await press('이 이름으로 부를게');
      expect(screen.getByRole('alert')).toHaveTextContent(
        '새 이름을 적어 주세요.',
      );
      await fireEvent.changeText(nameInput()!, '나비🐱');
      await press('이 이름으로 부를게');
      // 규칙 안내가 오류가 된다(같은 말을 두 번 쓰지 않는다)
      expect(screen.getByRole('alert')).toHaveTextContent(
        '한글·영문·숫자로 8자까지 지을 수 있어요.',
      );
      expect(
        screen.getAllByText('한글·영문·숫자로 8자까지 지을 수 있어요.'),
      ).toHaveLength(1);
      expect(mockSavePetName).not.toHaveBeenCalled();

      await press('닫기');
      expect(nameInput()).toBeNull();
      expect(screen.getByRole('button', { name: ASK })).toBeOnTheScreen();
      await wait(5000);
      expect(screen.queryByLabelText(EMPTY)).toBeNull();

      // 다시 열면 빈 칸으로 시작한다
      await press(ASK);
      expect(nameInput()).toHaveDisplayValue('');
      expect(screen.queryByRole('alert')).toBeNull();
    });

    test('저장하지 못하면 창에 알리고 창을 그대로 둔다', async () => {
      mockSavePetName.mockRejectedValueOnce(new ApiError(500, undefined));
      await quiet();
      await press(ASK);
      await fireEvent.changeText(nameInput()!, '나비');
      await press('이 이름으로 부를게');
      expect(screen.getByRole('alert')).toHaveTextContent(
        '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
      );
      expect(nameInput()).toHaveDisplayValue('나비');

      await press('이 이름으로 부를게');
      expect(nameInput()).toBeNull();
      expect(screen.getByLabelText('나비, 새 이름 고마워!')).toBeOnTheScreen();
    });

    test('별이 떨어지면 그 말이 끝난 뒤 이름을 묻는다', async () => {
      mockReduce = false;
      await seen(3);
      serve(5);
      await renderRoom();
      await screen.findByLabelText(stats(3, 0));
      expect(screen.queryByRole('button', { name: ASK })).toBeNull();
      await wait(10000 - 2600);
      expect(screen.getByLabelText('콩이, 별 2개 들어왔어!')).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: ASK })).toBeNull();
      await wait(2600);
      expect(screen.getByRole('button', { name: ASK })).toBeOnTheScreen();
    });

    test('떨어뜨릴 별을 정하기 전에는 묻지 않는다', async () => {
      // 기기에 둔 별 수를 읽는 중에 멈춘다
      jest
        .spyOn(AsyncStorage, 'getItem')
        .mockReturnValueOnce(new Promise(() => {}));
      const calls = serve(0);
      await renderRoom();
      await act(async () => {});
      expect(calls).toHaveLength(1);
      await wait(5000);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
    });

    test('꾸미기 상태에서는 묻는 말풍선을 숨기고, 완료하면 다시 묻는다', async () => {
      mockApi((_method, path) =>
        path === '/me/items'
          ? [200, { items: [] }]
          : [200, { stars: 3, items: [] }],
      );
      await seen(3);
      await renderRoom();
      await screen.findByRole('button', { name: ASK });
      await press('방 꾸미기');
      expect(screen.queryByRole('button', { name: ASK })).toBeNull();
      await press('완료');
      expect(screen.getByRole('button', { name: ASK })).toBeOnTheScreen();
    });

    test('지은 이름은 말하는 이로 보이고, 이름을 물은 펫은 다시 묻지 않는다', async () => {
      mockPetNames = { dog: '나비' };
      serve(0);
      await renderRoom();
      expect(
        await screen.findByLabelText(
          '나비, 오늘 할 일을 끝내면 저 유리병에 별이 들어와!',
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /다른 이름/ })).toBeNull();
    });
  });

  test('동작 줄이기를 켰거나 다른 탭에 있으면 움직이지 않는다', async () => {
    await quiet();
    const still = left('room-pet');
    await wait(60000);
    expect(shown('room-person')).toBe(0);
    expect(left('room-pet')).toBe(still);
    expect(screen.queryAllByTestId('room-twinkle')).toHaveLength(0);

    mockReduce = false;
    mockFocused = false;
    await screen.rerender(room());
    await wait(60000);
    expect(shown('room-person')).toBe(0);
    expect(left('room-pet')).toBe(still);
    expect(screen.queryAllByTestId('room-twinkle')).toHaveLength(0);
  });
});
