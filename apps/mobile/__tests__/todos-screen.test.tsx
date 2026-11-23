// 「할 일」 탭(할 일 목록)이 날짜별 목록을 받고, 체크·날짜 줄·지난 할 일 정리·앞으로 돌아올 때 다시 받기를 하고,
// 체크하면 펫이 잠깐 나와 한마디 하는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { focusManager } from '@tanstack/react-query';
import { DEFAULT_AVATARS, type Avatar } from '@starlit-days/pixel-art';
import {
  DAILY_STAR_CAP,
  type PetNames,
  type TodoDay,
} from '@starlit-days/shared';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  type AppStateStatus,
  type ViewStyle,
} from 'react-native';

import TodosScreen from '../src/app/(tabs)/todos';
import { QueryProvider } from '../src/query/query-provider';
import { mockApi } from '../test-support/mock-api';
import { testQueryClient } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

const mockRefreshTimeZone = jest.fn();
// 모습이 없으면 펫이 나오지 않는다. 펫 테스트가 모습을 넣는다
let mockMe: { id: number; avatar?: Avatar; petNames?: PetNames } = {
  id: 7,
};
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: 'signed-in',
    me: mockMe,
    reloadMe: jest.fn(),
    refreshTimeZone: mockRefreshTimeZone,
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    push: jest.fn(),
  },
  useIsFocused: () => true,
}));
const { router: mockRouter } = jest.requireMock<{
  router: { push: jest.Mock };
}>('expo-router');
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));
// 기기의 동작 줄이기는 테스트가 바꾼다
let mockReduce = true;
jest.mock('../src/ui/motion', () => ({
  nativeDriver: false,
  useReduceMotion: () => mockReduce,
}));

// 2026-11-18(수)이 오늘이다
const WATER = {
  id: 1,
  title: '물 마시기',
  date: '2026-11-18',
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  item: 'pot' as const,
  done: false,
  sameDay: false,
  star: false,
};
const BANK = {
  id: 2,
  title: '은행 가기',
  date: '2026-11-18',
  weekdays: null,
  item: null,
  done: true,
  sameDay: true,
  star: true,
};
const LEFT = {
  id: 3,
  title: '택배 보내기',
  date: '2026-11-16',
  weekdays: null,
  item: null,
  done: false,
  sameDay: false,
  star: false,
};

function dayOf(date: string, overrides: Partial<TodoDay> = {}): TodoDay {
  return { today: '2026-11-18', date, todos: [], overdue: [], ...overrides };
}

// 날짜 쿼리를 보고 그날 목록을 돌려주는 가짜 서버. 체크를 저장하면(status 204) 그날 목록에 남겨,
// 저장한 뒤 다시 받은 목록이 체크를 따른다. 오늘 날짜의 체크는 그날 체크이고, 그날 받은 별이 10개보다 적으면 별을 받는다
function serve(days: Record<string, TodoDay>, status = 204) {
  const stored: Record<string, TodoDay> = JSON.parse(JSON.stringify(days));
  return mockApi((method, path) => {
    if (method !== 'GET') {
      const saved = /^\/todos\/(\d+)\/completions\/([\d-]+)$/.exec(path);
      const day = saved && stored[saved[2]];
      if (status === 204 && day) {
        const done = method === 'PUT';
        const sameDay = done && day.date === day.today;
        const star =
          sameDay &&
          day.todos.filter((todo) => todo.star).length < DAILY_STAR_CAP;
        day.todos = day.todos.map((todo) =>
          todo.id === Number(saved[1])
            ? { ...todo, done, sameDay, star }
            : todo,
        );
      }
      return [status, { error: 'boom' }];
    }
    const date = /date=([\d-]+)/.exec(path)?.[1] ?? '2026-11-18';
    return [200, stored[date] ?? dayOf(date)];
  });
}

const TODAY = dayOf('2026-11-18', { todos: [WATER, BANK], overdue: [LEFT] });

// 앱이 앞으로 올 때 다시 받는 것까지 보려고 앱의 Provider로 그린다(재시도만 끈 클라이언트)
async function renderHome() {
  await render(
    <SafeArea>
      <QueryProvider client={testQueryClient()}>
        <TodosScreen />
      </QueryProvider>
    </SafeArea>,
  );
}

const requests = (calls: ReturnType<typeof mockApi>) =>
  calls.map(({ method, path }) => `${method} ${path}`);

beforeEach(() => {
  jest.clearAllMocks();
  // 앞 테스트가 앞으로 오게 한 포커스는 모듈 전역에 남는다. 처음처럼 되돌려 다음 'active'가 다시 받게 한다
  focusManager.setFocused(undefined);
  mockRefreshTimeZone.mockResolvedValue(undefined);
  mockConfirm.mockResolvedValue(true);
});

test('오늘 목록을 받아 날짜·할 일·반복·체크 상태를 보인다', async () => {
  const calls = serve({ '2026-11-18': TODAY });
  await renderHome();

  expect(await screen.findByText('11월 18일 수요일 · 오늘')).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: '물 마시기' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: '은행 가기' })).toBeChecked();
  expect(screen.getByText('매일')).toBeOnTheScreen();
  expect(
    screen.getByRole('radio', { name: '11월 18일 수요일, 오늘' }),
  ).toBeChecked();
  expect(requests(calls)).toEqual(['GET /todos']);
});

test('체크하면 바로 바뀌고 그날 기록을 저장하거나 지운 뒤 다시 받는다', async () => {
  const calls = serve({ '2026-11-18': TODAY });
  await renderHome();

  await fireEvent.press(
    await screen.findByRole('checkbox', { name: '물 마시기' }),
  );
  expect(screen.getByRole('checkbox', { name: '물 마시기' })).toBeChecked();
  await fireEvent.press(screen.getByRole('checkbox', { name: '은행 가기' }));
  expect(screen.getByRole('checkbox', { name: '은행 가기' })).not.toBeChecked();
  expect(requests(calls).slice(1)).toEqual([
    'PUT /todos/1/completions/2026-11-18',
    'GET /todos',
    'DELETE /todos/2/completions/2026-11-18',
    'GET /todos',
  ]);
  expect(screen.getByRole('checkbox', { name: '물 마시기' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: '은행 가기' })).not.toBeChecked();
});

test('체크를 여럿 저장하는 동안에는 다시 받지 않고, 모두 저장한 뒤 한 번 받는다', async () => {
  // 첫 저장을 붙잡아 두어 두 저장이 겹치게 한다
  let releaseFirst = () => {};
  let saves = 0;
  const calls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push(`${method} ${new URL(url).pathname}`);
    if (method === 'GET')
      return { ok: true, status: 200, json: async () => TODAY };
    if (++saves === 1)
      await new Promise<void>((resolve) => (releaseFirst = resolve));
    return { ok: true, status: 204, json: async () => undefined };
  }) as unknown as typeof fetch;
  await renderHome();

  await fireEvent.press(
    await screen.findByRole('checkbox', { name: '물 마시기' }),
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: '은행 가기' }));
  expect(calls).toEqual([
    'GET /todos',
    'PUT /todos/1/completions/2026-11-18',
    'DELETE /todos/2/completions/2026-11-18',
  ]);
  await act(async () => releaseFirst());
  expect(calls.slice(3)).toEqual(['GET /todos']);
});

test('별을 받은 체크에만 「+1」을, 그날 체크한 물건에만 「자랐어요」를 붙이고, 지난 날에는 「보상」을 붙이지 않는다', async () => {
  const STRETCH = {
    ...WATER,
    id: 6,
    title: '스트레칭',
    done: true,
    sameDay: true,
    star: true,
  };
  serve({
    // 은행 가기는 그날 체크지만 하루 10개를 넘어 별을 받지 못했다
    '2026-11-18': dayOf('2026-11-18', {
      todos: [WATER, { ...BANK, star: false }, STRETCH],
    }),
    // 지난 날에 체크한 물 마시기와 끝내지 않은 영양제
    '2026-11-17': dayOf('2026-11-17', {
      todos: [
        { ...WATER, done: true },
        { ...WATER, id: 9, title: '영양제' },
      ],
    }),
  });
  await renderHome();
  await screen.findByText('11월 18일 수요일 · 오늘');
  expect(screen.getAllByLabelText('보상으로 별 하나를 받았어요')).toHaveLength(
    1,
  );
  expect(screen.getAllByText('자랐어요')).toHaveLength(1);
  expect(screen.getAllByText('보상')).toHaveLength(1);

  await fireEvent.press(
    screen.getByRole('radio', { name: '11월 17일 화요일' }),
  );
  await screen.findByText('11월 17일 화요일');
  expect(screen.getByRole('checkbox', { name: '물 마시기' })).toBeChecked();
  expect(screen.queryByLabelText('보상으로 별 하나를 받았어요')).toBeNull();
  expect(screen.queryByText('자랐어요')).toBeNull();
  expect(screen.queryByText('보상')).toBeNull();
});

test('체크를 저장하지 못하면 다시 받아 되돌리고 알린다', async () => {
  serve({ '2026-11-18': TODAY }, 500);
  await renderHome();

  await fireEvent.press(
    await screen.findByRole('checkbox', { name: '물 마시기' }),
  );
  expect(screen.getByRole('checkbox', { name: '물 마시기' })).not.toBeChecked();
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
});

test('날짜 줄로 다른 날과 앞뒤 주를 보고, 앞으로 올 날은 체크하지 않는다', async () => {
  const calls = serve({
    '2026-11-18': TODAY,
    // 서버는 어느 날을 받아도 지난 할 일을 같이 준다
    '2026-11-20': dayOf('2026-11-20', { todos: [WATER], overdue: [LEFT] }),
  });
  await renderHome();

  await fireEvent.press(
    await screen.findByRole('radio', { name: '11월 20일 금요일' }),
  );
  expect(await screen.findByText('11월 20일 금요일')).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: '물 마시기' })).toBeDisabled();
  expect(
    screen.getByText('앞으로 올 날은 그날 체크할 수 있어요.'),
  ).toBeOnTheScreen();
  // 지난 할 일은 오늘을 볼 때만 보인다
  expect(screen.queryByText('지난 할 일 1개')).toBeNull();
  // 진행 카드는 다른 날에도 그 자리에 그날 진행을 보인다(날짜 줄이 들썩이지 않게)
  expect(screen.getByLabelText('이날 1개 중 0개 끝냈어요')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '지난주' }));
  expect(await screen.findByText('11월 13일 금요일')).toBeOnTheScreen();
  expect(screen.getByText('이날 할 일이 없어요.')).toBeOnTheScreen();
  expect(screen.getByLabelText('이날 할 일 0개')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '오늘 보기' }));
  expect(await screen.findByText('11월 18일 수요일 · 오늘')).toBeOnTheScreen();
  expect(screen.getByLabelText('오늘 2개 중 1개 끝냈어요')).toBeOnTheScreen();
  expect(requests(calls)).toEqual([
    'GET /todos',
    'GET /todos?date=2026-11-20',
    'GET /todos?date=2026-11-13',
    'GET /todos',
  ]);
});

test('지난 할 일을 오늘로·모두 오늘로 옮기고, 확인한 뒤에만 지운다', async () => {
  const calls = serve({ '2026-11-18': TODAY });
  await renderHome();
  expect(await screen.findByText('지난 할 일 1개')).toBeOnTheScreen();
  expect(screen.getByText('11월 16일')).toBeOnTheScreen();

  await fireEvent.press(
    screen.getByRole('button', { name: '택배 보내기 오늘로' }),
  );
  expect(calls.at(-2)).toMatchObject({
    method: 'PATCH',
    path: '/todos/3',
    body: { date: '2026-11-18' },
  });
  expect(calls.at(-1)?.path).toBe('/todos');

  await fireEvent.press(screen.getByRole('button', { name: '모두 오늘로' }));
  expect(calls.at(-2)).toMatchObject({
    method: 'POST',
    path: '/todos/overdue/move-to-today',
  });

  mockConfirm.mockResolvedValueOnce(false);
  const before = calls.length;
  await fireEvent.press(
    screen.getByRole('button', { name: '택배 보내기 지우기' }),
  );
  expect(calls).toHaveLength(before);

  await fireEvent.press(
    screen.getByRole('button', { name: '택배 보내기 지우기' }),
  );
  expect(mockConfirm).toHaveBeenLastCalledWith(
    '할 일을 지울까요?',
    '택배 보내기\n지운 할 일은 목록에서 사라져요.',
    '지우기',
  );
  expect(calls.at(-2)).toMatchObject({ method: 'DELETE', path: '/todos/3' });

  await fireEvent.press(
    screen.getByRole('button', { name: '택배 보내기 다른 날로' }),
  );
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/todos/[id]',
    params: { id: '3' },
  });
});

test('할 일을 누르면 고치기, 할 일 더하기는 만들기 화면으로 간다', async () => {
  serve({ '2026-11-18': TODAY });
  await renderHome();

  await fireEvent.press(
    await screen.findByRole('button', { name: '물 마시기 고치기' }),
  );
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/todos/[id]',
    params: { id: '1' },
  });
  await fireEvent.press(screen.getByRole('button', { name: '할 일 더하기' }));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/todos/new');
});

test('앱이 다시 앞으로 오면 기기 시간대를 알린 뒤 목록을 다시 받는다', async () => {
  let onChange: ((state: AppStateStatus) => void) | undefined;
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      onChange = listener;
      return { remove: jest.fn() };
    });
  const calls = serve({ '2026-11-18': TODAY });
  await renderHome();
  await screen.findByText('11월 18일 수요일 · 오늘');

  mockRefreshTimeZone.mockImplementationOnce(async () => {
    // 시간대를 알리는 동안에는 아직 다시 받지 않는다
    expect(calls).toHaveLength(1);
  });
  await act(async () => onChange?.('active'));
  expect(mockRefreshTimeZone).toHaveBeenCalledTimes(1);
  expect(requests(calls)).toEqual(['GET /todos', 'GET /todos']);
});

test('목록을 다시 받는 중에 체크하면 늦게 온 목록은 버리고, 저장한 뒤 다시 받는다', async () => {
  let onChange: ((state: AppStateStatus) => void) | undefined;
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      onChange = listener;
      return { remove: jest.fn() };
    });
  // 두 번째 목록(체크 전 서버 상태)은 붙잡아 두었다가 체크를 저장하는 동안 보낸다.
  // 저장한 뒤 다시 받기는 실패하게 해서, 늦게 온 목록을 버리지 않으면 체크가 풀린 채 남는 것을 본다
  let releaseList = () => {};
  const calls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push(`${method} ${new URL(url).pathname}`);
    if (method !== 'GET') {
      releaseList();
      // 놓은 목록 응답이 화면까지 가도록 마이크로태스크를 넉넉히 넘긴다(타이머를 쓰면 act 밖에서 끝난다)
      for (let i = 0; i < 20; i++) await Promise.resolve();
      return { ok: true, status: 204, json: async () => undefined };
    }
    if (calls.length === 2)
      await new Promise<void>((resolve) => (releaseList = resolve));
    if (calls.length > 3)
      return { ok: false, status: 500, json: async () => ({ error: 'boom' }) };
    return { ok: true, status: 200, json: async () => TODAY };
  }) as unknown as typeof fetch;
  await renderHome();
  await screen.findByRole('checkbox', { name: '물 마시기' });

  await act(async () => onChange?.('active'));
  await fireEvent.press(screen.getByRole('checkbox', { name: '물 마시기' }));

  expect(screen.getByRole('checkbox', { name: '물 마시기' })).toBeChecked();
  expect(calls).toEqual([
    'GET /todos',
    'GET /todos',
    'PUT /todos/1/completions/2026-11-18',
    'GET /todos',
  ]);
});

test('목록을 받지 못하면 문구와 다시 불러오기를 보인다', async () => {
  globalThis.fetch = jest
    .fn()
    .mockRejectedValue(new TypeError('Network request failed'));
  await renderHome();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '인터넷 연결을 확인하고 다시 해 주세요.',
  );

  serve({ '2026-11-18': TODAY });
  await fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' }));
  expect(
    await screen.findByRole('checkbox', { name: '물 마시기' }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

describe('체크할 때 펫 반응', () => {
  const RUN = {
    id: 4,
    title: '산책하기',
    date: '2026-11-18',
    weekdays: null,
    item: null,
    done: false,
    sameDay: false,
    star: false,
  };
  const READ = { ...RUN, id: 5, title: '책 읽기' };
  // 물 마시기·산책하기·책 읽기는 아직이고 은행 가기는 끝냈다
  const BUSY = dayOf('2026-11-18', { todos: [WATER, RUN, READ, BANK] });
  let random: jest.SpyInstance<number, []>;
  beforeEach(() => {
    jest.useFakeTimers();
    mockMe = { id: 7, avatar: { ...DEFAULT_AVATARS.f, pet: 'cat' } };
    mockReduce = true;
    random = jest.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    jest.useRealTimers();
    mockMe = { id: 7 };
    random.mockRestore();
  });
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const check = async (name: string) =>
    fireEvent.press(await screen.findByRole('checkbox', { name }));

  test('체크하면 화면 아래에 펫이 나와 한마디 하고 2.6초 뒤 사라지며, 체크를 풀 때는 나오지 않는다', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    serve({ '2026-11-18': BUSY });
    await renderHome();
    expect(screen.queryByTestId('check-cheer')).toBeNull();

    await check('물 마시기');
    expect(screen.getByLabelText('치즈, 잘했어!')).toBeOnTheScreen();
    // iOS는 화면 읽기 프로그램에 말을 알린다
    expect(announce).toHaveBeenLastCalledWith('치즈, 잘했어!');
    await wait(2600 - 1);
    expect(screen.getByTestId('check-cheer')).toBeOnTheScreen();
    await wait(1);
    expect(screen.queryByTestId('check-cheer')).toBeNull();

    await check('은행 가기');
    expect(
      screen.getByRole('checkbox', { name: '은행 가기' }),
    ).not.toBeChecked();
    expect(screen.queryByTestId('check-cheer')).toBeNull();
    announce.mockRestore();
  });

  test('새로 체크하면 2.6초를 다시 세고 바로 앞에 한 말은 하지 않으며, 오늘 할 일을 다 끝낸 체크에는 다 끝낸 말을 한다', async () => {
    serve({ '2026-11-18': BUSY });
    await renderHome();

    await check('물 마시기');
    await wait(2000);
    await check('산책하기');
    // 「잘했어!」를 빼면 「하나 끝! 멋져」가 처음이다
    expect(screen.getByLabelText('치즈, 하나 끝! 멋져')).toBeOnTheScreen();
    await wait(2600 - 1);
    expect(screen.getByTestId('check-cheer')).toBeOnTheScreen();

    // 은행 가기는 끝냈으니 책 읽기가 오늘의 마지막이다
    await check('책 읽기');
    expect(
      screen.getByLabelText('치즈, 오늘 할 일 다 끝냈어!'),
    ).toBeOnTheScreen();
  });

  test('별을 받는 체크에만 별 이야기를, 오늘 날짜의 체크에만 오늘 이야기를 하고, 별을 받지 못한 체크에는 「+1」이 없다', async () => {
    // 말 목록의 마지막 말(별을 받으면 별 이야기, 오늘이면 오늘 이야기)을 고른다
    random.mockReturnValue(0.99);
    serve({
      '2026-11-18': BUSY,
      '2026-11-17': dayOf('2026-11-17', { todos: [RUN, READ] }),
    });
    await renderHome();
    await check('물 마시기');
    expect(screen.getByLabelText('치즈, 별 하나 들어왔어!')).toBeOnTheScreen();
    await wait(2600);

    // 지난 날 체크
    await fireEvent.press(
      screen.getByRole('radio', { name: '11월 17일 화요일' }),
    );
    await check('산책하기');
    expect(screen.getByLabelText('치즈, 와, 해냈다!')).toBeOnTheScreen();
    expect(screen.queryByLabelText('보상으로 별 하나를 받았어요')).toBeNull();
    await wait(2600);
  });

  test('그날 별을 10개 받았으면 오늘 체크에도 별 이야기와 「+1」이 없다', async () => {
    random.mockReturnValue(0.99);
    const starred = Array.from({ length: DAILY_STAR_CAP }, (_, i) => ({
      ...RUN,
      id: 100 + i,
      title: `일 ${i}`,
      done: true,
      sameDay: true,
      star: true,
    }));
    serve({
      '2026-11-18': dayOf('2026-11-18', { todos: [RUN, READ, ...starred] }),
    });
    await renderHome();
    await check('산책하기');
    expect(screen.getByLabelText('치즈, 오늘도 해냈네')).toBeOnTheScreen();
    expect(
      screen.getAllByLabelText('보상으로 별 하나를 받았어요'),
    ).toHaveLength(DAILY_STAR_CAP);
  });

  test('회원이 지은 펫 이름이 말하는 이로 보인다', async () => {
    mockMe = { ...mockMe, petNames: { cat: '나비' } };
    serve({ '2026-11-18': BUSY });
    await renderHome();
    await check('물 마시기');
    expect(screen.getByLabelText('나비, 잘했어!')).toBeOnTheScreen();
  });

  test('동작 줄이기를 끄면 펫이 두 번 폴짝 뛰고, 켜면 뛰지 않는다', async () => {
    serve({ '2026-11-18': BUSY });
    await renderHome();
    // 겹쳐 둔 두 장(웃는 얼굴, 뛰어오른 웃는 얼굴) 가운데 보이는 장
    const lifted = () => {
      const frame = screen.getByTestId('check-cheer-pet').children[1];
      return (
        typeof frame !== 'string' &&
        StyleSheet.flatten(frame.props.style as ViewStyle)?.opacity !== 0
      );
    };

    await check('물 마시기');
    expect(lifted()).toBe(false);
    await wait(2600);

    mockReduce = false;
    await check('산책하기');
    const hops = [lifted()];
    for (let n = 0; n < 3; n++) {
      await wait(175);
      hops.push(lifted());
    }
    expect(hops).toEqual([true, false, true, false]);
  });

  test('모습을 아직 받지 못했으면 펫이 나오지 않는다', async () => {
    mockMe = { id: 7 };
    serve({ '2026-11-18': BUSY });
    await renderHome();
    await check('물 마시기');
    expect(screen.queryByTestId('check-cheer')).toBeNull();
  });
});
