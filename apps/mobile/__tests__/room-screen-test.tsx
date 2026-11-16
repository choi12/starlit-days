// 내 방 탭이 화면 크기에 맞춰 방을 그리고, 위 상태 표시에 별 수·가득 찬 병 수를 보이고, 놓인 물건을 배경과 함께 그리고,
// 탭으로 돌아오면 다시 받고, 설정으로 가고, 사람·펫이 움직이는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { StyleSheet, type ViewStyle } from 'react-native';

import RoomScreen from '../src/app/(tabs)/room';
import { mockApi } from '../test-support/mock-api';
import { SafeArea } from '../test-support/safe-area';

jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: 'signed-in',
    me: { id: 7, avatar: mockAvatar },
    reloadMe: jest.fn(),
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
const mockAvatar = DEFAULT_AVATARS.f;
// 배경을 그릴 때 받은 물건을 본다
jest.mock('@starlit-days/pixel-art', () => {
  const actual = jest.requireActual<typeof import('@starlit-days/pixel-art')>(
    '@starlit-days/pixel-art',
  );
  return { ...actual, roomBackground: jest.fn(actual.roomBackground) };
});
const { roomBackground: mockRoomBackground } = jest.requireMock<{
  roomBackground: jest.Mock;
}>('@starlit-days/pixel-art');
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
// 탭이 보이는지는 테스트가 바꾼다
let mockFocused = true;
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useIsFocused: () => mockFocused,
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

const room = () => (
  <SafeArea>
    <RoomScreen />
  </SafeArea>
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

const stats = (inJar: number, full: number) =>
  `별 ${inJar}개 / 16개, 가득 찬 병 ${full}개`;

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockReduce = true;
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
  expect(screen.getByText('×2')).toBeOnTheScreen();
  expect(
    screen.getByRole('image', { name: '내 캐릭터와 펫이 있는 방' }),
  ).toBeOnTheScreen();
  expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
    'GET /me/room',
  ]);
  expect(calls[0].authorization).toBe('Bearer session-1');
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

test('설정 단추로 설정 화면을 연다', async () => {
  serve(0);
  await renderRoom();
  await fireEvent.press(await screen.findByRole('button', { name: '설정' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/settings');
});

describe('움직임', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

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

  async function lively() {
    mockReduce = false;
    serve(0);
    await renderRoom();
    await screen.findByLabelText(stats(0, 0));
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
    // 5.8초에 오른쪽에서 쉬는 펫을 1.2초 흘깃 본다
    await wait(5800 - 3750);
    expect(shown('room-person')).toBe(4);
    await wait(1200);
    expect(shown('room-person')).toBe(0);
    // 7.4초부터 1.6초 웃는다
    await wait(400);
    expect(shown('room-person')).toBe(6);
    await wait(1600);
    expect(shown('room-person')).toBe(0);
  });

  test('펫은 쉬다가 다른 자리로 콩콩 뛰어가고, 사람은 고개를 돌려 따라보다가 펫이 오면 웃으며 콩콩 뛴다', async () => {
    await lively();
    const start = left('room-pet');
    const ground = top('room-person');

    // 펫은 처음 자리(사람 오른쪽)에 14초 머문다
    await wait(14000 - 1);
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
    // 11걸음째에는 펫이 사람 가운데를 지나 사람이 왼쪽을 본다
    await wait(130 * 9);
    expect(shown('room-person')).toBe(2);

    // 21걸음 뒤 왼쪽 자리에 닿으면 사람이 웃으며 위·아래·위·아래 콩콩 뛰고 머리 위에 하트가 뜬다
    expect(screen.queryByTestId('room-heart')).toBeNull();
    await wait(130 * 11);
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

    // 왼쪽 자리에서 14초 쉬고 다시 오른쪽으로 간다
    const end = left('room-pet');
    expect(end).toBeLessThan(first);
    await wait(5000 - 1075);
    expect(left('room-pet')).toBe(end);
    await wait(14000);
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

  test('동작 줄이기를 켰거나 다른 탭에 있으면 움직이지 않는다', async () => {
    serve(0);
    await renderRoom();
    await screen.findByLabelText(stats(0, 0));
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
