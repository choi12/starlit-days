// 이웃 탭이 화면 크기에 맞춰 건물을 그리고, 받은 창문 불빛(켜짐·꺼짐·빈 방)으로 배경을 그리며 불 켜진 이웃 수를 보이고,
// 탭으로 돌아오면 다시 받고, 확인 창을 거쳐 이웃 바꾸기로 다시 고른 건물을 보이고, 받지 못하면 알리고 다시 불러오며, 하늘 별이 반짝이고,
// 이웃 창문을 누르면 그 이웃 방을, 내 창문을 누르면 「내 방」 탭을 열고, 받은 건물의 친구 소식으로 하단 「친구」 탭의 점을 고치는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BUILDING_NEIGHBORS } from '@starlit-days/pixel-art';
import { StyleSheet, Text, type ViewStyle } from 'react-native';
import type { MyBuilding } from '@starlit-days/shared';

import NeighborsScreen from '../src/app/(tabs)/neighbors';
import {
  FriendNewsProvider,
  useFriendNews,
} from '../src/friends/friend-news-context';
import { fitBuilding } from '../src/neighbors/scene';
import { fitScene } from '../src/room/scene';
import { hudInset } from '../src/ui/hud';
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: 'signed-in',
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
// 배경을 그릴 때 받은 창문 불빛을 본다
jest.mock('@starlit-days/pixel-art', () => {
  const actual = jest.requireActual<typeof import('@starlit-days/pixel-art')>(
    '@starlit-days/pixel-art',
  );
  return { ...actual, buildingBackground: jest.fn(actual.buildingBackground) };
});
const { buildingBackground: mockBuildingBackground } = jest.requireMock<{
  buildingBackground: jest.Mock;
}>('@starlit-days/pixel-art');
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
// 확인 창의 답은 테스트가 정한다(처음에는 바꾸기)
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));
// 탭이 보이는지는 테스트가 바꾼다
let mockFocused = true;
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    push: jest.fn(),
    navigate: jest.fn(),
  },
  useIsFocused: () => mockFocused,
}));
const { router: mockRouter } = jest.requireMock<{
  router: { push: jest.Mock; navigate: jest.Mock };
}>('expo-router');
// 기기의 동작 줄이기는 테스트가 바꾼다(처음에는 켜져 있어 움직이지 않는다)
let mockReduce = true;
jest.mock('../src/ui/motion', () => ({
  nativeDriver: false,
  useReduceMotion: () => mockReduce,
}));

type Reply = MyBuilding | [number];
// 부를 때마다 답을 차례로 돌려주는 가짜 서버(마지막 답은 계속 준다). 상태 코드 배열이면 그 오류를 주고,
// Promise면 그것이 풀릴 때까지 답하지 않는다. 받은 요청을 「메서드 경로」로 쌓는다
function serve(...replies: (Reply | Promise<Reply>)[]) {
  const calls: string[] = [];
  const tokens: (string | undefined)[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    calls.push(`${init.method ?? 'GET'} ${new URL(url).pathname}`);
    tokens.push((init.headers as Record<string, string>).Authorization);
    const reply = await (replies.length > 1 ? replies.shift()! : replies[0]);
    const [status, body] = Array.isArray(reply)
      ? [reply[0], { error: 'boom' }]
      : [200, reply];
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response;
  }) as typeof fetch;
  return { calls, tokens };
}

// 앞 칸부터 켜짐·꺼짐 상태를 주고 나머지는 빈 방인 건물
function building(mine: boolean, ...neighbors: boolean[]): MyBuilding {
  return {
    mine: { lit: mine },
    neighbors: Array.from({ length: BUILDING_NEIGHBORS }, (_, i) =>
      i < neighbors.length
        ? { lit: neighbors[i], nickname: `이웃${i + 1}`, avatar: null }
        : null,
    ),
    friends: false,
  };
}
const lights = (...neighbors: boolean[]) =>
  Array.from({ length: BUILDING_NEIGHBORS }, (_, i) =>
    i < neighbors.length ? neighbors[i] : null,
  );

function deferred() {
  let resolve!: (reply: Reply) => void;
  const promise = new Promise<Reply>((r) => (resolve = r));
  return { promise, resolve };
}

// 하단 「친구」 탭 점이 읽는 친구 소식 값
function FriendNewsProbe() {
  const [friendNews] = useFriendNews();
  return <Text>{friendNews ? '친구 소식 있음' : '친구 소식 없음'}</Text>;
}

const neighbors = () => (
  <FriendNewsProvider>
    <TestQuery>
      <SafeArea>
        <NeighborsScreen />
        <FriendNewsProbe />
      </SafeArea>
    </TestQuery>
  </FriendNewsProvider>
);

// 탭 바를 뺀 390×761 화면으로 잰 것처럼 알린다
async function renderNeighbors() {
  await render(neighbors());
  await fireEvent(screen.getByTestId('neighbors-screen'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 761 } },
  });
}

const count = (lit: number, all: number) =>
  `불 켜진 이웃 창문 ${lit}개 / ${all}개`;
const change = () => screen.getByRole('button', { name: '이웃 바꾸기' });
// 그린 요소의 style. 글자 조각이면 없다
const styleOf = (node: string | { props: Record<string, unknown> }) =>
  typeof node === 'string' ? undefined : (node.props.style as ViewStyle);

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockReduce = true;
  mockConfirm.mockResolvedValue(true);
});

test('화면을 잰 뒤 건물을 그리고, 받은 불빛으로 창문을 켜고 위에 불 켜진 이웃 창문 수를 보인다', async () => {
  const { calls, tokens } = serve(building(true, true, false, true));
  await render(neighbors());
  expect(screen.queryByRole('image')).toBeNull();
  await fireEvent(screen.getByTestId('neighbors-screen'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 761 } },
  });

  expect(await screen.findByLabelText(count(2, 3))).toBeOnTheScreen();
  expect(screen.getByText('2/3')).toBeOnTheScreen();
  expect(
    screen.getByRole('image', {
      name: `내 창문과 이웃 창문이 있는 건물. ${count(2, 3)}, 내 창문 켜짐`,
    }),
  ).toBeOnTheScreen();
  expect(mockBuildingBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    true,
    lights(true, false, true),
  );
  expect(calls).toEqual(['GET /me/neighbors']);
  expect(tokens).toEqual(['Bearer session-1']);
});

test('창문 수를 누르면 설명을 띄우고, 설명이나 그 밖 어디를 눌러도 닫는다', async () => {
  serve(building(true, true, false, true));
  await renderNeighbors();
  const pill = await screen.findByLabelText(count(2, 3));
  await fireEvent.press(pill);
  expect(screen.getByText(/놀러 갈 수 있어요/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '창문 설명 닫기' }));
  expect(screen.queryByText(/놀러 갈 수 있어요/)).toBeNull();

  await fireEvent.press(pill);
  await fireEvent.press(
    screen.getByTestId('help-backdrop', { includeHiddenElements: true }),
  );
  expect(screen.queryByText(/놀러 갈 수 있어요/)).toBeNull();
});

test('받기 전에는 모든 창문을 꺼진 채로 그리고 수를 보이지 않는다', async () => {
  serve(deferred().promise);
  await renderNeighbors();

  expect(
    screen.getByRole('image', { name: '내 창문과 이웃 창문이 있는 건물' }),
  ).toBeOnTheScreen();
  expect(mockBuildingBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    false,
    Array(BUILDING_NEIGHBORS).fill(false),
  );
  expect(screen.queryByText(/\//)).toBeNull();
  expect(change()).toBeOnTheScreen();
});

test('받은 뒤 이웃이 사는 창문(켜짐·꺼짐)을 누르면 이름표를 띄우고 「놀러 가기」로 그 칸 번호의 이웃 방을 열며, 빈 방은 누를 수 없다', async () => {
  serve(building(false, true, false));
  await renderNeighbors();
  await screen.findByLabelText(count(1, 2));

  const windows = screen.getAllByRole('button', { name: /번째 이웃 창문/ });
  expect(windows.map((button) => button.props.accessibilityLabel)).toEqual([
    '1번째 이웃 창문, 불 켜짐',
    '2번째 이웃 창문, 불 꺼짐',
  ]);
  // 불은 그날 끝낸 할 일이 하나라도 있으면 켜진다
  await fireEvent.press(
    screen.getByRole('button', { name: '1번째 이웃 창문, 불 켜짐' }),
  );
  expect(screen.getByText('오늘 끝낸 할 일이 있어요.')).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole('button', { name: '2번째 이웃 창문, 불 꺼짐' }),
  );
  // 바로 가지 않고 이름표를 띄운다. 같은 창문을 다시 누르면 닫는다
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(screen.getByTestId('building-name-tag')).toHaveTextContent(
    /이웃2의 방/,
  );
  expect(screen.getByText('아직 오늘 끝낸 할 일이 없어요.')).toBeOnTheScreen();
  // 이름표가 내 창문에 걸쳐도 「놀러 가기」가 가려지지 않게 내 창문 버튼보다 뒤에(위에) 그린다
  const scene = screen.getByTestId('building-mine').parent!.children;
  expect(
    scene.indexOf(screen.getByTestId('building-name-tag')),
  ).toBeGreaterThan(scene.indexOf(screen.getByTestId('building-mine')));
  await fireEvent.press(
    screen.getByRole('button', { name: '이웃2의 방에 놀러 가기' }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/visit/[slot]',
    params: { slot: '1' },
  });
  expect(screen.queryByTestId('building-name-tag')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: '내 방으로 가기' }));
  expect(mockRouter.navigate).toHaveBeenCalledWith('/');
});

test('받기 전에는 어느 창문도 누를 수 없다', async () => {
  serve(deferred().promise);
  await renderNeighbors();

  expect(screen.queryByRole('button', { name: /번째 이웃 창문/ })).toBeNull();
  expect(screen.queryByRole('button', { name: '내 방으로 가기' })).toBeNull();
});

test('창문 버튼은 그 창문 자리와 크기에 얹는다', async () => {
  serve(building(true, true));
  await renderNeighbors();
  await screen.findByLabelText(count(1, 1));

  const fit = fitBuilding(390, 761, hudInset(0));
  const expected = (r: { x: number; y: number; w: number; h: number }) => ({
    left: fit.left + r.x * fit.cell,
    top: r.y * fit.cell,
    width: r.w * fit.cell,
    height: r.h * fit.cell,
  });
  expect(
    StyleSheet.flatten(styleOf(screen.getByTestId('building-neighbor-0'))),
  ).toMatchObject(expected(fit.layout.neighbors[0]));
  expect(
    StyleSheet.flatten(styleOf(screen.getByTestId('building-mine'))),
  ).toMatchObject(expected(fit.layout.mine));
});

test('이웃이 없으면 모두 빈 방으로 그리고 「이웃 없음」을 보인다', async () => {
  serve(building(false));
  await renderNeighbors();

  expect(await screen.findByLabelText('이웃 없음')).toBeOnTheScreen();
  expect(
    screen.getByRole('image', {
      name: '내 창문과 이웃 창문이 있는 건물. 이웃 없음, 내 창문 꺼짐',
    }),
  ).toBeOnTheScreen();
  expect(mockBuildingBackground).toHaveBeenLastCalledWith(
    expect.anything(),
    false,
    lights(),
  );
});

test('같은 불빛을 다시 그리지 않고, 탭으로 다시 오면 다시 받아 새로 켜진 창문을 보인다', async () => {
  const { calls } = serve(building(false, false, false), building(true, true));
  await renderNeighbors();
  expect(await screen.findByLabelText(count(0, 2))).toBeOnTheScreen();
  const drawn = mockBuildingBackground.mock.calls.length;
  await screen.rerender(neighbors());
  expect(mockBuildingBackground).toHaveBeenCalledTimes(drawn);

  mockFocused = false;
  await screen.rerender(neighbors());
  mockFocused = true;
  await screen.rerender(neighbors());
  expect(await screen.findByLabelText(count(1, 1))).toBeOnTheScreen();
  expect(calls).toEqual(['GET /me/neighbors', 'GET /me/neighbors']);
});

test('이웃 바꾸기를 누르면 다시 고른 건물을 보이고, 받는 동안은 다시 누를 수 없다', async () => {
  const later = deferred();
  const { calls } = serve(building(true, true, true), later.promise);
  await renderNeighbors();
  expect(await screen.findByLabelText(count(2, 2))).toBeOnTheScreen();

  await act(() => fireEvent.press(change()));
  expect(mockConfirm).toHaveBeenLastCalledWith(
    '이웃을 바꿀까요?',
    '새 이웃으로 건물을 다시 채워요. 지금 이웃은 다시 찾을 수 없어요.',
    '바꾸기',
  );
  expect(change()).toBeDisabled();
  await act(() => fireEvent.press(change()));
  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(calls).toEqual(['GET /me/neighbors', 'POST /me/neighbors/refresh']);

  await act(async () => later.resolve(building(true, false, true, false)));
  expect(await screen.findByLabelText(count(1, 3))).toBeOnTheScreen();
  expect(change()).not.toBeDisabled();
});

test('확인 창에서 취소하면 이웃을 바꾸지 않는다', async () => {
  const { calls } = serve(building(true, true));
  await renderNeighbors();
  expect(await screen.findByLabelText(count(1, 1))).toBeOnTheScreen();

  mockConfirm.mockResolvedValueOnce(false);
  await act(() => fireEvent.press(change()));
  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(calls).toEqual(['GET /me/neighbors']);
  expect(change()).not.toBeDisabled();
});

test('이웃 바꾸기보다 늦게 온 앞의 건물은 버린다', async () => {
  const first = deferred();
  const { calls } = serve(first.promise, building(false, true));
  await renderNeighbors();

  await act(() => fireEvent.press(change()));
  expect(await screen.findByLabelText(count(1, 1))).toBeOnTheScreen();
  await act(async () => first.resolve(building(true, false, false)));
  expect(screen.getByLabelText(count(1, 1))).toBeOnTheScreen();
  expect(calls).toEqual(['GET /me/neighbors', 'POST /me/neighbors/refresh']);
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
  serve([500], building(true, true));
  await renderNeighbors();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' })),
  );
  expect(await screen.findByLabelText(count(1, 1))).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('이웃을 바꾸지 못하면 알리고 지금 건물을 그대로 둔다', async () => {
  serve(building(false, true, false), [500]);
  await renderNeighbors();
  expect(await screen.findByLabelText(count(1, 2))).toBeOnTheScreen();

  await act(() => fireEvent.press(change()));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(screen.getByLabelText(count(1, 2))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '다시 불러오기' })).toBeNull();
  expect(change()).not.toBeDisabled();
});

test('받은 건물에 본 적 없는 친구 소식이 있으면 하단 「친구」 탭 점을 켜고, 다시 받아 소식이 없으면 끈다', async () => {
  const { calls } = serve(
    { ...building(true, true), friends: true },
    building(true, true),
  );
  await renderNeighbors();

  // 친구는 하단 탭으로 옮겨 이 화면에는 「친구」 버튼이 없다
  expect(screen.queryByRole('button', { name: /^친구/ })).toBeNull();
  expect(await screen.findByText('친구 소식 있음')).toBeOnTheScreen();

  mockFocused = false;
  await screen.rerender(neighbors());
  mockFocused = true;
  await screen.rerender(neighbors());
  expect(await screen.findByText('친구 소식 없음')).toBeOnTheScreen();
  expect(calls).toEqual(['GET /me/neighbors', 'GET /me/neighbors']);
});

test('넓은 화면에서는 건물을 가운데 480dp 폭으로 그린다', async () => {
  serve(building(false));
  await render(neighbors());
  await fireEvent(screen.getByTestId('neighbors-screen'), 'layout', {
    nativeEvent: { layout: { width: 1280, height: 671 } },
  });
  await screen.findByLabelText('이웃 없음');
  const [column] = screen.getByTestId('neighbors-screen').children;
  expect(typeof column).not.toBe('string');
  expect(StyleSheet.flatten(styleOf(column))).toMatchObject({
    width: 480,
    height: 671,
  });
});

test('여러 화면에서 칸 크기가 내 방과 같다', () => {
  for (const [width, height] of [
    [375, 618],
    [390, 761],
    [402, 793],
    [412, 836],
    [480, 671],
    [480, 400],
  ])
    for (const top of [0, 20, 62])
      expect(fitBuilding(width, height, hudInset(top)).cell).toBe(
        fitScene(width, height, hudInset(top)).cell,
      );
});

describe('하늘 반짝임', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const levels = () =>
    screen
      .getAllByTestId('building-twinkle')
      .map((star) => StyleSheet.flatten(styleOf(star))?.opacity);

  test('별 여섯이 1.5초마다 하나씩 반짝인다', async () => {
    mockReduce = false;
    serve(building(false));
    await renderNeighbors();
    await screen.findByLabelText('이웃 없음');

    expect(levels()).toEqual([0, 0, 0, 0, 0, 0]);
    await wait(500);
    expect(levels()).toEqual([0.5, 0, 0, 0, 0, 0]);
    await wait(1500);
    expect(levels()).toEqual([0, 0.5, 0, 0, 0, 0]);
  });

  test('동작 줄이기를 켰거나 다른 탭에 있으면 반짝이지 않는다', async () => {
    serve(building(false));
    await renderNeighbors();
    await screen.findByLabelText('이웃 없음');
    expect(screen.queryAllByTestId('building-twinkle')).toHaveLength(0);

    mockReduce = false;
    mockFocused = false;
    await screen.rerender(neighbors());
    expect(screen.queryAllByTestId('building-twinkle')).toHaveLength(0);
  });
});
