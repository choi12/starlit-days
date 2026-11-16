// 내 방 탭이 화면 크기에 맞춰 방을 그리고, 위 상태 표시에 별 수·가득 찬 병 수를 보이고, 놓인 물건을 배경과 함께 그리고,
// 탭으로 돌아오면 다시 받고, 설정으로 가고, 사람·펫이 움직이고, 펫을 누르면 반응하고, 꾸미기 상태에서 칸에 물건을 놓고 빼는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DEFAULT_AVATARS, avatarPerson } from '@starlit-days/pixel-art';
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

test('설정 버튼으로 설정 화면을 연다', async () => {
  serve(0);
  await renderRoom();
  await fireEvent.press(await screen.findByRole('button', { name: '설정' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/settings');
});

describe('꾸미기', () => {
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
    expect(requests(calls)).toEqual(['GET /me/room', 'GET /me/items']);

    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    expect(screen.queryByTestId('slot-pot-0')).toBeNull();
    expect(screen.getByLabelText(stats(3, 0))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '방 꾸미기' })).toBeOnTheScreen();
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
      screen.getByText('끝낸 날 15일 · 15일 더 하면 자라요'),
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

    test('반응하는 동안 펫은 걷지 않고, 끝나면 그 자리에서 다시 14초 쉰다', async () => {
      await lively();
      const start = left('room-pet');
      await wait(10000);
      await fireEvent.press(petButton());
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();

      await wait(14000 - 1);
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
      serve(0);
      await renderRoom();
      await screen.findByLabelText(stats(0, 0));
      await fireEvent.press(petButton());

      // 졸기를 골라도 졸지 않고 펫을 누를 때 하는 말을 한다
      expect(shown('room-pet')).toBe(5);
      expect(screen.getByLabelText('콩이, 오늘도 고마워')).toBeOnTheScreen();
      await wait(2600);
      expect(screen.queryByTestId('pet-bubble')).toBeNull();
      expect(shown('room-pet')).toBe(0);
    });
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
