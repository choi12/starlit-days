// 이웃 방 화면이 화면을 잰 뒤 칸 번호로 이웃 방을 받아(방문을 남긴다) 주인의 방과 아래 이름 리본, 손님인 내 사람·펫을 그리고, 두 사람이 마주 보며,
// 응원하면 「응원했어요」로 바뀌고 손님 펫이 하트를 띄우고, 이미 응원했으면 처음부터 누를 수 없고, 받지 못하면 알리고 다시 불러오며,
// 펫을 누르면 말없이 동작만 하고, 「방명록」으로 그 칸의 방명록을 열고, 「⋯」 메뉴로 주인을 차단하면 건물로 돌아가고, 돌아가기로 건물로 돌아가며,
// 친구 버튼이 주인과의 사이에 따라 신청·수락을 보내거나 누를 수 없고, 한도면 까닭을 알리며,
// 방 열쇠로 연 방은 그 열쇠로 받고·응원하고·친구 신청하고·방명록을 열고·차단하는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  DEFAULT_AVATARS,
  DEFAULT_ROOM_STYLE,
  ROOM_ITEM_NAMES,
  type Avatar,
} from '@starlit-days/pixel-art';
import { StyleSheet, type ViewStyle } from 'react-native';
import type { NeighborRoom } from '@starlit-days/shared';

import KeyVisitScreen from '../src/app/rooms/[key]/index';
import VisitScreen from '../src/app/visit/[slot]';
import { BUBBLE_MS, TAP_LINES } from '../src/pet/lines';
import { fitScene } from '../src/room/scene';
import { hudInset } from '../src/ui/hud';
import { colors } from '../src/ui/styles';
import { mockApi } from '../test-support/mock-api';
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

// 손님인 나는 곰돌이와 사는 남자, 방 주인은 강아지와 사는 여자다
const mockGuest: Avatar = { ...DEFAULT_AVATARS.m, pet: 'bear' };
const OWNER: Avatar = DEFAULT_AVATARS.f;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: 'signed-in',
    me: { id: 7, avatar: mockGuest, petNames: {} },
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
// 배경을 그릴 때 받은 물건·가득 찬 병 수와, 유리병을 그릴 때 쌓인 별 수를 본다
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
// 확인 창의 답은 테스트가 정한다
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
    push: jest.fn(),
  },
  useIsFocused: () => true,
  // 칸으로 여는 화면은 slot을, 열쇠로 여는 화면은 key를 읽는다
  useLocalSearchParams: () => mockParams,
}));
// 깊은 주소로 받은 값. 틀린 값은 테스트가 바꾼다
const PARAMS = { slot: '3', key: 'abcdefghijklmnop' };
let mockParams = PARAMS;
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock; push: jest.Mock };
}>('expo-router');
// 기기의 동작 줄이기는 테스트가 바꾼다(처음에는 켜져 있어 움직이지 않는다)
let mockReduce = true;
jest.mock('../src/ui/motion', () => ({
  nativeDriver: false,
  useReduceMotion: () => mockReduce,
}));

function neighborRoom(overrides: Partial<NeighborRoom> = {}): NeighborRoom {
  return {
    avatar: OWNER,
    nickname: '별빛',
    stars: 37,
    items: [{ kind: 'pot', slot: 1, days: 3 }],
    style: DEFAULT_ROOM_STYLE,
    cheered: false,
    friend: 'none',
    ...overrides,
  };
}

type Reply = NeighborRoom | [number] | null;
// 친구 신청의 답. [상태 코드, 오류 코드]면 그 오류를 준다
type FriendReply = { status: 'sent' | 'friends' } | [number, string];
// 방문 요청에는 visits를, 응원 요청에는 cheers를, 친구 신청에는 friends를 차례로 돌려주는 가짜 서버(마지막 답은 계속 준다).
// 상태 코드 배열이면 그 오류를 준다. 차단은 늘 성공한다
function serve(
  visits: Reply[],
  cheers: Reply[] = [null],
  friends: FriendReply[] = [{ status: 'sent' }],
) {
  return mockApi((method, path) => {
    if (path === '/me/blocks') return [204];
    if (path.endsWith('/friend-request')) {
      if (method === 'DELETE') return [204];
      const reply = friends.length > 1 ? friends.shift()! : friends[0];
      return Array.isArray(reply)
        ? [reply[0], { error: reply[1] }]
        : [200, reply];
    }
    const list = method === 'POST' ? visits : cheers;
    const reply = list.length > 1 ? list.shift()! : list[0];
    if (Array.isArray(reply)) return [reply[0], { error: 'not-found' }];
    return reply === null ? [204] : [200, reply];
  });
}

// 390×844 화면으로 잰 것처럼 알린다
async function renderVisit(Screen = VisitScreen) {
  await render(
    <SafeArea>
      <TestQuery>
        <Screen />
      </TestQuery>
    </SafeArea>,
  );
  await fireEvent(screen.getByTestId('visit-screen'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 844 } },
  });
}

const LABEL = '별빛의 방. 이웃과 이웃의 펫, 손님으로 온 내 캐릭터와 펫이 있다';
// 그린 요소의 style. 글자 조각이면 없다
const styleOf = (node: string | { props: Record<string, unknown> }) =>
  typeof node === 'string' ? undefined : (node.props.style as ViewStyle);
const left = (testID: string): number =>
  StyleSheet.flatten(styleOf(screen.getByTestId(testID)))?.left as number;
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
const cheerButton = () => screen.getByRole('button', { name: '응원하기' });

beforeEach(() => {
  jest.clearAllMocks();
  mockReduce = true;
  mockParams = PARAMS;
});

test('깊은 주소의 칸 번호·방 열쇠가 틀리면 요청을 보내지 않고 열 수 없다고 알린다', async () => {
  const calls = serve([neighborRoom()]);
  // 라우터가 %2F를 풀어 준 열쇠를 그대로 경로에 넣으면 URL이 「..」를 접어 다른 api(친구 신청 수락)를 부르게 된다
  const wrong = [
    [VisitScreen, { slot: 'abc', key: '' }],
    [VisitScreen, { slot: '07', key: '' }],
    [VisitScreen, { slot: '99', key: '' }],
    [KeyVisitScreen, { slot: '', key: '../me/friend-requests/12/accept?' }],
    [KeyVisitScreen, { slot: '', key: 'abcdefghijklmno' }],
  ] as const;
  for (const [Screen, params] of wrong) {
    mockParams = params;
    await render(
      <SafeArea>
        <TestQuery>
          <Screen />
        </TestQuery>
      </SafeArea>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      '이 방은 열 수 없어요. 주소를 다시 확인해 주세요.',
    );
    await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
    await screen.unmount();
  }
  expect(calls).toEqual([]);
  expect(mockRouter.back).toHaveBeenCalledTimes(wrong.length);
});

test('화면을 잰 뒤 칸 번호로 이웃 방을 받아, 주인이 꾸민 방과 손님인 내 사람·펫을 그린다', async () => {
  const calls = serve([neighborRoom()]);
  await render(
    <SafeArea>
      <TestQuery>
        <VisitScreen />
      </TestQuery>
    </SafeArea>,
  );
  expect(screen.queryByRole('image')).toBeNull();
  await fireEvent(screen.getByTestId('visit-screen'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 844 } },
  });

  expect(
    await screen.findByRole('image', {
      name: `${LABEL}. 놓인 물건은 ${ROOM_ITEM_NAMES.pot}`,
    }),
  ).toBeOnTheScreen();
  expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
    'POST /me/neighbors/3/visits',
  ]);
  expect(calls[0].authorization).toBe('Bearer session-1');
  // 16개마다 병이 차서 37개는 가득 찬 병 2개와 별 5개다
  expect(mockRoomBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    2,
    [{ kind: 'pot', slot: 1, days: 3 }],
    DEFAULT_ROOM_STYLE,
  );
  expect(mockStarJar).toHaveBeenLastCalledWith(5);
  // 손님(나)은 문 쪽, 주인은 그 오른쪽이고, 펫은 각자 바깥쪽이다
  const { cell, layout, left: shift } = fitScene(390, 844, hudInset(0));
  expect(left('visit-guest')).toBe(shift + layout.visit.guest.x * cell);
  expect(left('visit-owner')).toBe(shift + layout.visit.owner.x * cell);
  expect(left('visit-guest-pet')).toBeLessThan(left('visit-guest'));
  expect(left('visit-owner-pet')).toBeGreaterThan(left('visit-owner'));
  expect(cheerButton()).toBeEnabled();
});

test('아래 가운데 리본에 주인 닉네임을 붙여 「○○의 방」으로 쓰고, 아직 짓지 않은 주인은 「이웃」이라 부른다', async () => {
  serve([neighborRoom()]);
  await renderVisit();
  expect(await screen.findByText('별빛의 방')).toBeOnTheScreen();
  await screen.unmount();

  serve([neighborRoom({ nickname: null, items: [] })]);
  await renderVisit();
  expect(await screen.findByText('이웃의 방')).toBeOnTheScreen();
  expect(
    screen.getByRole('image', {
      name: '이웃의 방. 이웃과 이웃의 펫, 손님으로 온 내 캐릭터와 펫이 있다',
    }),
  ).toBeOnTheScreen();
});

test('받기 전에는 빈 방만 그리고 사람·펫·응원 버튼·이름표가 없다', async () => {
  // 답하지 않는 서버
  globalThis.fetch = jest.fn(() => new Promise(() => {})) as typeof fetch;
  await renderVisit();

  expect(
    screen.getByRole('image', {
      name: '이웃의 방. 이웃과 이웃의 펫, 손님으로 온 내 캐릭터와 펫이 있다',
    }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('이웃의 방')).toBeNull();
  expect(screen.queryByTestId('visit-guest')).toBeNull();
  expect(screen.queryByTestId('visit-jar')).toBeNull();
  expect(screen.queryByRole('button', { name: '응원하기' })).toBeNull();
  expect(screen.queryByRole('button', { name: '방명록' })).toBeNull();
  expect(screen.queryByRole('button', { name: /메뉴$/ })).toBeNull();
  expect(screen.getByRole('button', { name: '돌아가기' })).toBeOnTheScreen();
});

test('손님은 오른쪽의 주인을, 주인은 왼쪽의 손님을 본다', async () => {
  serve([neighborRoom()]);
  await renderVisit();
  await screen.findByTestId('visit-guest');

  // 사람 장은 [가운데, 왼쪽, 오른쪽으로 돌린 고개] × [뜬 눈, 감은 눈], 6은 웃는 얼굴이다
  expect(shown('visit-guest')).toBe(4);
  expect(shown('visit-owner')).toBe(2);
});

test('오늘 이미 응원했으면 처음부터 「응원했어요」이고 누를 수 없으며 하트를 띄우지 않는다', async () => {
  serve([neighborRoom({ cheered: true })]);
  await renderVisit();

  expect(
    await screen.findByRole('button', { name: '응원했어요' }),
  ).toBeDisabled();
  expect(screen.queryByTestId('visit-guest-pet-heart')).toBeNull();
});

test('응원을 보내지 못하면 알리고 버튼은 「응원하기」 그대로다', async () => {
  serve([neighborRoom()], [[500]]);
  await renderVisit();
  await screen.findByTestId('visit-guest');

  await fireEvent.press(cheerButton());
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(cheerButton()).toBeEnabled();
  expect(screen.queryByTestId('visit-guest-pet-heart')).toBeNull();
});

test('그 칸에 이웃이 없으면 건물로 돌아가 다시 고르라고 알린다', async () => {
  serve([[404]]);
  await renderVisit();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '이 이웃은 이제 건물에 없어요. 건물로 돌아가 다시 골라 주세요.',
  );
  expect(screen.queryByTestId('visit-guest')).toBeNull();
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
  const calls = serve([[500], neighborRoom()]);
  await renderVisit();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  await fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' }));
  expect(await screen.findByTestId('visit-guest')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(calls).toHaveLength(2);
});

test('「방명록」으로 그 칸의 방명록을 주인 닉네임과 함께 연다', async () => {
  serve([neighborRoom()]);
  await renderVisit();
  await fireEvent.press(await screen.findByRole('button', { name: '방명록' }));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/guestbook/[slot]',
    params: { slot: '3', owner: '별빛' },
  });
  await screen.unmount();

  // 닉네임을 아직 짓지 않은 주인은 빈 이름으로 넘겨 방명록이 「이웃」이라 부른다
  serve([neighborRoom({ nickname: null })]);
  await renderVisit();
  await fireEvent.press(await screen.findByRole('button', { name: '방명록' }));
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/guestbook/[slot]',
    params: { slot: '3', owner: '' },
  });
});

test('「⋯」로 주인 메뉴를 열어 묻고 차단하면 그 칸으로 차단하고 건물로 돌아간다', async () => {
  const calls = serve([neighborRoom()]);
  mockConfirm.mockResolvedValue(true);
  await renderVisit();
  await act(async () =>
    fireEvent.press(await screen.findByRole('button', { name: '별빛 메뉴' })),
  );
  expect(screen.getByRole('header', { name: '별빛' })).toBeOnTheScreen();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '차단하기' })),
  );

  expect(mockConfirm).toHaveBeenCalledWith(
    '별빛 님을 차단할까요?',
    expect.any(String),
    '차단하기',
  );
  const block = calls.find(({ path }) => path === '/me/blocks');
  expect(block).toMatchObject({ method: 'POST', body: { slot: 3 } });
  expect(mockRouter.back).toHaveBeenCalled();
});

test('닉네임을 아직 짓지 않은 주인의 메뉴는 「이웃」이라 부른다', async () => {
  serve([neighborRoom({ nickname: null })]);
  await renderVisit();
  await act(async () =>
    fireEvent.press(await screen.findByRole('button', { name: '이웃 메뉴' })),
  );
  expect(screen.getByRole('header', { name: '이웃' })).toBeOnTheScreen();
});

test('돌아가기로 건물로 돌아간다', async () => {
  serve([neighborRoom()]);
  await renderVisit();

  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(mockRouter.back).toHaveBeenCalled();
});

describe('친구 버튼', () => {
  const friendButton = (name: string) => screen.getByRole('button', { name });

  test('친구 사이가 아니면 「친구 신청」을 눌러 그 칸으로 신청하고 「친구 신청 취소」로 바뀌며, 확인하면 신청을 취소한다', async () => {
    const calls = serve([neighborRoom()]);
    await renderVisit();
    await screen.findByTestId('visit-guest');
    expect(friendButton('친구 신청')).toBeEnabled();

    await act(() => fireEvent.press(friendButton('친구 신청')));
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /me/neighbors/3/visits',
      'PUT /me/neighbors/3/friend-request',
    ]);
    expect(screen.queryByRole('alert')).toBeNull();

    // 확인 창에서 그만두면 그대로다
    mockConfirm.mockResolvedValueOnce(false);
    await act(() => fireEvent.press(friendButton('친구 신청 취소')));
    expect(mockConfirm).toHaveBeenLastCalledWith(
      '별빛 님에게 보낸 친구 신청을 취소할까요?',
      '',
      '신청 취소',
    );
    expect(calls).toHaveLength(2);

    mockConfirm.mockResolvedValueOnce(true);
    await act(() => fireEvent.press(friendButton('친구 신청 취소')));
    expect(calls.at(-1)).toMatchObject({
      method: 'DELETE',
      path: '/me/neighbors/3/friend-request',
    });
    expect(friendButton('친구 신청')).toBeEnabled();
  });

  test('주인이 나에게 신청했으면 「수락하기」를 눌러 같은 요청으로 친구가 되고 「친구」가 되어 누를 수 없다', async () => {
    const calls = serve(
      [neighborRoom({ friend: 'received' })],
      [null],
      [{ status: 'friends' }],
    );
    await renderVisit();

    await act(async () =>
      fireEvent.press(await screen.findByRole('button', { name: '수락하기' })),
    );
    expect(calls.at(-1)).toMatchObject({
      method: 'PUT',
      path: '/me/neighbors/3/friend-request',
    });
    expect(friendButton('친구')).toBeDisabled();
  });

  test('이미 신청했으면 처음부터 「친구 신청 취소」이고, 친구면 누를 수 없다', async () => {
    serve([neighborRoom({ friend: 'sent' })]);
    await renderVisit();
    expect(
      await screen.findByRole('button', { name: '친구 신청 취소' }),
    ).toBeEnabled();
    await screen.unmount();

    serve([neighborRoom({ friend: 'friends' })]);
    await renderVisit();
    expect(await screen.findByRole('button', { name: '친구' })).toBeDisabled();
  });

  test('받기 전에는 친구 버튼이 없다', async () => {
    // 답하지 않는 서버
    globalThis.fetch = jest.fn(() => new Promise(() => {})) as typeof fetch;
    await renderVisit();
    expect(screen.queryByRole('button', { name: '친구 신청' })).toBeNull();
  });

  test.each([
    [
      409,
      'friend-limit',
      '친구는 100명까지예요. 친구를 끊으면 새 친구를 맺을 수 있어요.',
    ],
    [
      409,
      'their-friend-limit',
      '이 이웃은 친구가 가득 차서 지금은 친구가 될 수 없어요.',
    ],
    [
      429,
      'daily-limit',
      '24시간 동안 보낼 수 있는 친구 신청을 모두 보냈어요. 나중에 다시 해 주세요.',
    ],
    [
      404,
      'not-found',
      '이 이웃은 이제 건물에 없어요. 건물로 돌아가 다시 골라 주세요.',
    ],
    [500, 'boom', '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.'],
  ])(
    '신청이 %s %s로 실패하면 까닭을 알리고 버튼은 그대로다',
    async (status, code, message) => {
      serve([neighborRoom()], [null], [[status, code]]);
      await renderVisit();
      await screen.findByTestId('visit-guest');

      await act(() => fireEvent.press(friendButton('친구 신청')));
      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(friendButton('친구 신청')).toBeEnabled();
    },
  );
});

describe('방 열쇠로 연 방', () => {
  const requests = (calls: { method: string; path: string }[]) =>
    calls.map(({ method, path }) => `${method} ${path}`);

  test('그 열쇠로 방을 받고(방문을 남긴다) 응원한다', async () => {
    const calls = serve([neighborRoom()]);
    await renderVisit(KeyVisitScreen);
    expect(await screen.findByTestId('visit-guest')).toBeOnTheScreen();
    await act(() => fireEvent.press(cheerButton()));

    expect(requests(calls)).toEqual([
      'POST /rooms/abcdefghijklmnop/visits',
      'PUT /rooms/abcdefghijklmnop/cheer',
    ]);
    expect(
      screen.getByRole('button', { name: '응원했어요' }),
    ).toBeOnTheScreen();
  });

  test('그 이웃이 탈퇴했거나 어느 쪽이든 차단했으면 지금 열 수 없다고 알린다', async () => {
    serve([[404]]);
    await renderVisit(KeyVisitScreen);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이 이웃의 방은 지금 열 수 없어요.',
    );
    expect(screen.queryByTestId('visit-guest')).toBeNull();
  });

  test('그 열쇠로 친구 신청을 보내고 취소한다', async () => {
    const calls = serve([neighborRoom()]);
    await renderVisit(KeyVisitScreen);
    await act(async () =>
      fireEvent.press(await screen.findByRole('button', { name: '친구 신청' })),
    );
    mockConfirm.mockResolvedValueOnce(true);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '친구 신청 취소' })),
    );

    expect(requests(calls)).toEqual([
      'POST /rooms/abcdefghijklmnop/visits',
      'PUT /rooms/abcdefghijklmnop/friend-request',
      'DELETE /rooms/abcdefghijklmnop/friend-request',
    ]);
  });

  test('「방명록」으로 그 열쇠의 방명록을 주인 닉네임과 함께 연다', async () => {
    serve([neighborRoom()]);
    await renderVisit(KeyVisitScreen);
    await fireEvent.press(
      await screen.findByRole('button', { name: '방명록' }),
    );
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/rooms/[key]/guestbook',
      params: { key: 'abcdefghijklmnop', owner: '별빛' },
    });
  });

  test('「⋯」로 주인을 차단하면 그 열쇠로 차단하고 연 화면으로 돌아간다', async () => {
    const calls = serve([neighborRoom()]);
    mockConfirm.mockResolvedValue(true);
    await renderVisit(KeyVisitScreen);
    await act(async () =>
      fireEvent.press(await screen.findByRole('button', { name: '별빛 메뉴' })),
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '차단하기' })),
    );

    const block = calls.find(({ path }) => path === '/me/blocks');
    expect(block).toMatchObject({
      method: 'POST',
      body: { roomKey: 'abcdefghijklmnop' },
    });
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

// 가짜 타이머를 쓰는 테스트는 파일 끝에 둔다(뒤에 실제 타이머 테스트가 오면 화면을 받지 못하고 멈췄다, 2026-11-18)
// 두 사람·두 펫 머리 위 하트
const HEARTS = [
  'visit-guest-heart',
  'visit-owner-heart',
  'visit-guest-pet-heart',
  'visit-owner-pet-heart',
];

test('들어오면 주인이 「어서 와!」, 이어서 손님이 「안녕!」 말풍선으로 인사하고, 그동안 둘이 웃는다', async () => {
  jest.useFakeTimers();
  try {
    serve([neighborRoom()]);
    await renderVisit();
    await screen.findByTestId('visit-guest');
    await act(() => jest.advanceTimersByTime(400));
    expect(screen.getByTestId('greeting-bubble')).toHaveProp(
      'accessibilityLabel',
      '별빛, 어서 와!',
    );
    expect(shown('visit-guest')).toBe(6);
    expect(shown('visit-owner')).toBe(6);
    await act(() => jest.advanceTimersByTime(1700));
    // 손님 닉네임이 없으면 「나」라고 부른다
    expect(screen.getByTestId('greeting-bubble')).toHaveProp(
      'accessibilityLabel',
      '나, 안녕!',
    );
    await act(() => jest.advanceTimersByTime(1700));
    expect(screen.queryByTestId('greeting-bubble')).toBeNull();
    // 인사가 끝나면 다시 서로를 본다
    expect(shown('visit-guest')).toBe(4);
    expect(shown('visit-owner')).toBe(2);
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});

test('응원하면 응원을 보내고 흐린 「응원했어요」로 바뀌며, 두 사람과 두 펫이 하트를 띄우고 웃다가 말 하나만큼 뒤에 돌아온다', async () => {
  jest.useFakeTimers();
  try {
    const calls = serve([neighborRoom()]);
    await renderVisit();
    await screen.findByTestId('visit-guest');
    // 인사가 끝난 뒤에 응원한다
    await act(() => jest.advanceTimersByTime(4000));
    for (const id of HEARTS) expect(screen.queryByTestId(id)).toBeNull();

    // 응원하기 전에는 강조 색 바탕이고, 한 뒤에는 흐린 테두리다
    const style = (name: string) =>
      StyleSheet.flatten(styleOf(screen.getByRole('button', { name })));
    expect(style('응원하기')?.backgroundColor).toBe(colors.accent);
    expect(style('돌아가기')?.backgroundColor).toBe(colors.overlay);
    await fireEvent.press(cheerButton());
    expect(
      await screen.findByRole('button', { name: '응원했어요' }),
    ).toBeDisabled();
    expect(style('응원했어요')).toMatchObject({
      backgroundColor: colors.overlay,
      borderColor: colors.tabOff,
    });
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /me/neighbors/3/visits',
      'PUT /me/neighbors/3/cheer',
    ]);
    for (const id of HEARTS) expect(screen.getByTestId(id)).toBeOnTheScreen();
    expect(shown('visit-guest-pet')).toBe(5);
    expect(shown('visit-owner-pet')).toBe(5);
    expect(shown('visit-guest')).toBe(6);
    expect(shown('visit-owner')).toBe(6);

    await act(() => jest.advanceTimersByTime(BUBBLE_MS));
    for (const id of HEARTS) expect(screen.queryByTestId(id)).toBeNull();
    expect(shown('visit-guest-pet')).toBe(0);
    expect(shown('visit-guest')).toBe(4);
    expect(shown('visit-owner')).toBe(2);
  } finally {
    // 가짜 타이머가 켜진 채로 화면을 내린 뒤 실제 타이머로 돌아간다(먼저 돌아가면 다음 테스트들이 멈춘다)
    await screen.unmount();
    jest.useRealTimers();
  }
});

describe('펫 누르기', () => {
  let random: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduce = false;
    // 동작은 Math.random으로 고른다. 폴짝·하트·같이 콩콩·졸기 차례라 0.3이면 하트다
    random = jest.spyOn(Math, 'random').mockReturnValue(0.3);
  });
  // 가짜 타이머가 켜진 채로 화면을 내린 뒤 실제 타이머로 돌아간다(먼저 돌아가면 다음 테스트들이 멈춘다)
  afterEach(async () => {
    await screen.unmount();
    random.mockRestore();
    jest.useRealTimers();
  });

  test('이웃 펫을 누르면 말풍선 없이 하트를 띄우고, 하는 동안 다시 누른 것은 무시한다', async () => {
    serve([neighborRoom()]);
    await renderVisit();
    await screen.findByTestId('visit-owner-pet');

    const pet = screen.getByRole('button', { name: '이웃 펫 쓰다듬기' });
    await fireEvent.press(pet);
    expect(screen.getByTestId('visit-owner-pet-heart')).toBeOnTheScreen();
    expect(shown('visit-owner-pet')).toBe(5);
    for (const line of TAP_LINES) expect(screen.queryByText(line)).toBeNull();
    // 손님 펫은 그대로다
    expect(screen.queryByTestId('visit-guest-pet-heart')).toBeNull();

    // 하는 동안 다시 누르면 동작을 새로 고르지 않는다
    const picked = random.mock.calls.length;
    random.mockReturnValue(0);
    await fireEvent.press(pet);
    await act(() => jest.advanceTimersByTime(BUBBLE_MS));
    expect(screen.queryByTestId('visit-owner-pet-heart')).toBeNull();
    expect(random).toHaveBeenCalledTimes(picked);
  });

  test('같이 콩콩이면 그 펫과 사는 사람이 콩콩 뛰며 머리 위에 하트를 띄운다', async () => {
    serve([neighborRoom()]);
    await renderVisit();
    await screen.findByTestId('visit-guest-pet');

    // 폴짝·하트·같이 콩콩·졸기에서 0.6이면 같이 콩콩이다
    random.mockReturnValue(0.6);
    await fireEvent.press(
      screen.getByRole('button', { name: '내 펫 쓰다듬기' }),
    );
    expect(screen.getByTestId('visit-guest-heart')).toBeOnTheScreen();
    expect(screen.queryByTestId('visit-owner-heart')).toBeNull();
  });
});

test('웹 스택이 위에 방명록을 열어 화면을 숨기면(크기 0) 방을 그대로 두어, 돌아와도 인사를 다시 하지 않는다', async () => {
  jest.useFakeTimers();
  try {
    serve([neighborRoom()]);
    await renderVisit();
    await screen.findByTestId('visit-guest');
    await act(() => jest.advanceTimersByTime(4000));
    expect(screen.queryByTestId('greeting-bubble')).toBeNull();

    const layout = (width: number, height: number) =>
      fireEvent(screen.getByTestId('visit-screen'), 'layout', {
        nativeEvent: { layout: { width, height } },
      });
    await layout(0, 0);
    expect(screen.getByTestId('visit-guest')).toBeOnTheScreen();
    await layout(390, 844);
    await act(() => jest.advanceTimersByTime(400));
    expect(screen.queryByTestId('greeting-bubble')).toBeNull();
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});
