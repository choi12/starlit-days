// 「소식」 화면이 날마다 놀러 온 이웃 수, 받은 방명록 글 수, 응원한 이웃의 모습·닉네임을 오늘·어제·날짜 이름으로 보이고, 받은 목록의 가장 늦은 소식 시각으로
// 본 시각을 남기며, 화면이 다시 보이면 다시 받고, 빈 목록·오류를 알리고, 본 시각을 남기지 못해도 화면은 그대로이고, 응원한 이웃의 모습·닉네임을 누르면 그 방을 열쇠로 열고,
// 「⋯」 메뉴로 차단하면 소식을 다시 받는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import type { News } from '@starlit-days/shared';

import NewsScreen from '../src/app/news';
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

const CAT_GIRL = {
  avatar: { ...DEFAULT_AVATARS.f, pet: 'cat' },
  nickname: '나비',
  roomKey: 'cat-girl-room-key',
} as const;
const DOG_BOY = {
  avatar: { ...DEFAULT_AVATARS.m, pet: 'dog' },
  nickname: '콩떡',
  roomKey: 'dog-boy-room-key',
} as const;

// 2026-11-18(수)이 오늘인 소식. 오늘·어제·11월 9일에 이웃이 다녀갔고, 오늘·11월 9일에 방명록 글을 받았다
const NEWS: News = {
  today: '2026-11-18',
  days: [
    {
      day: '2026-11-18',
      visitors: 3,
      guestbook: 2,
      cheers: [
        { id: 31, ...CAT_GIRL },
        { id: 30, ...DOG_BOY },
      ],
    },
    { day: '2026-11-17', visitors: 1, guestbook: 0, cheers: [] },
    {
      day: '2026-11-09',
      visitors: 2,
      guestbook: 1,
      cheers: [{ id: 12, ...DOG_BOY }],
    },
  ],
  latest: '2026-11-18T03:04:00.000Z',
};

// 목록은 lists를 차례로(숫자면 그 상태 코드로) 주고, 본 시각 남기기는 seen, 차단은 block 상태 코드로 답하는 가짜 서버
function serve(lists: (News | number)[], seen = 204, block = 204) {
  return mockApi((method) => {
    if (method === 'PUT') return [seen, seen === 204 ? undefined : {}];
    if (method === 'POST')
      return [block, block === 204 ? undefined : { error: 'not-found' }];
    const list = lists.length > 1 ? lists.shift()! : lists[0];
    return typeof list === 'number' ? [list, {}] : [200, list];
  });
}

const requests = (calls: { method: string; path: string }[]) =>
  calls.map(({ method, path }) => `${method} ${path}`);

async function renderNews() {
  await render(
    <SafeArea>
      <TestQuery>
        <NewsScreen />
      </TestQuery>
    </SafeArea>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
});

test('날마다 놀러 온 이웃 수와 응원한 이웃의 모습·닉네임을 오늘·어제·날짜 이름으로 보인다', async () => {
  serve([NEWS]);
  await renderNews();

  const headings = await screen.findAllByRole('header');
  expect(headings.map((h) => h.props.children)).toEqual([
    '소식',
    '오늘',
    '어제',
    '11월 9일 월요일',
  ]);
  expect(screen.getByText('이웃 3명이 놀러 왔어요')).toBeOnTheScreen();
  expect(screen.getByText('그중 2명이 응원했어요')).toBeOnTheScreen();
  expect(screen.getByText('이웃 1명이 놀러 왔어요')).toBeOnTheScreen();
  expect(screen.getByText('이웃 2명이 놀러 왔어요')).toBeOnTheScreen();
  expect(screen.getByText('그중 1명이 응원했어요')).toBeOnTheScreen();
  // 응원한 이웃은 모습(누르면 그 방이 열린다)과 닉네임, 옆의 「⋯」 메뉴 버튼이다
  expect(
    screen.getByRole('button', { name: '나비의 방 가기' }),
  ).toBeOnTheScreen();
  expect(
    screen.getAllByRole('button', { name: '콩떡의 방 가기' }),
  ).toHaveLength(2);
  expect(screen.getByRole('button', { name: '나비 메뉴' })).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: '콩떡 메뉴' })).toHaveLength(2);
  expect(screen.getByText('나비')).toBeOnTheScreen();
  expect(screen.getAllByText('콩떡')).toHaveLength(2);
  // 응원이 없는 날은 응원 줄과 모습이 없다
  expect(screen.getAllByText(/명이 응원했어요$/)).toHaveLength(2);
});

test('방명록 글을 받은 날에만 그날 받은 글 수를 보인다', async () => {
  serve([NEWS]);
  await renderNews();
  await screen.findByText('이웃 3명이 놀러 왔어요');

  const lines = screen.getAllByText(/^방명록에 글 \d+개를 남겼어요$/);
  expect(lines).toHaveLength(2);
  expect(lines[0]).toHaveTextContent('방명록에 글 2개를 남겼어요');
  expect(lines[1]).toHaveTextContent('방명록에 글 1개를 남겼어요');
});

test('하루 안에서 응원 줄은 놀러 온 이웃 줄 바로 다음이고(「그중」이 놀러 온 이웃을 가리킨다), 응원한 이웃의 모습 뒤에 방명록 줄이 온다', async () => {
  serve([NEWS]);
  await renderNews();
  await screen.findByText('이웃 3명이 놀러 왔어요');

  // 오늘 카드의 줄과 응원한 이웃의 모습을 화면 순서대로 모은다
  const today = screen.getAllByText(
    /^(이웃 3명이 놀러 왔어요|그중 2명이 응원했어요|방명록에 글 2개를 남겼어요|나비)$/,
  );
  expect(today.map((node) => node.props.children)).toEqual([
    expect.arrayContaining(['이웃 ']),
    expect.arrayContaining(['그중', ' ']),
    '나비',
    expect.arrayContaining(['방명록에 글', ' ']),
  ]);
});

test('사람 수와 글 수는 굵게 보인다', async () => {
  serve([NEWS]);
  await renderNews();
  await screen.findByText('이웃 3명이 놀러 왔어요');

  // 오늘 「이웃 3명」·「글 2개」·「그중 2명」, 11월 9일 「이웃 2명」·「글 1개」·「그중 1명」
  for (const count of ['3명', '2개', '2명', '1개', '1명'])
    for (const node of screen.getAllByText(count))
      expect(node).toHaveStyle({ fontWeight: '700' });
  expect(screen.getAllByText(/^\d+[명개]$/)).toHaveLength(7);
  // 나머지 말은 굵지 않다
  expect(screen.getByText('이웃 3명이 놀러 왔어요')).not.toHaveStyle({
    fontWeight: '700',
  });
});

test('닉네임을 아직 짓지 않은 이웃은 「이웃」으로 보인다', async () => {
  serve([
    {
      ...NEWS,
      days: [
        {
          day: '2026-11-18',
          visitors: 1,
          guestbook: 0,
          cheers: [{ id: 31, ...CAT_GIRL, nickname: null }],
        },
      ],
    },
  ]);
  await renderNews();

  expect(
    await screen.findByRole('button', { name: '이웃 메뉴' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('이웃')).toBeOnTheScreen();
});

test('받은 목록의 가장 늦은 소식 시각으로 본 시각을 남긴다', async () => {
  const calls = serve([NEWS]);
  await renderNews();
  await screen.findByText('이웃 3명이 놀러 왔어요');

  expect(requests(calls)).toEqual(['GET /me/news', 'PUT /me/news/seen']);
  expect(calls[1].body).toEqual({ latest: '2026-11-18T03:04:00.000Z' });
  expect(calls[1].authorization).toBe('Bearer session-1');
});

test('소식이 없으면 알리고 본 시각은 남기지 않는다', async () => {
  const calls = serve([{ today: '2026-11-18', days: [], latest: null }]);
  await renderNews();

  expect(
    await screen.findByText(
      '아직 받은 소식이 없어요. 이웃이 내 방에 놀러 오거나 응원하거나 방명록에 글을 남기면 여기에 모여요.',
    ),
  ).toBeOnTheScreen();
  expect(requests(calls)).toEqual(['GET /me/news']);
});

test('본 시각을 남기지 못해도 소식은 그대로 보이고 오류를 알리지 않는다', async () => {
  const calls = serve([NEWS], 500);
  await renderNews();
  await screen.findByText('이웃 3명이 놀러 왔어요');
  await act(async () => {});

  expect(requests(calls)).toEqual(['GET /me/news', 'PUT /me/news/seen']);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
  serve([500, NEWS]);
  await renderNews();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' })),
  );
  expect(await screen.findByText('이웃 3명이 놀러 왔어요')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('응원한 이웃의 모습이나 닉네임을 누르면 그 이웃의 방을 열쇠로 열고 메뉴는 열지 않는다', async () => {
  serve([NEWS]);
  await renderNews();

  await fireEvent.press(
    await screen.findByRole('button', { name: '나비의 방 가기' }),
  );
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'cat-girl-room-key' },
  });
  await fireEvent.press(screen.getAllByText('콩떡')[0]);
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/rooms/[key]',
    params: { key: 'dog-boy-room-key' },
  });
  expect(screen.queryByRole('button', { name: '차단하기' })).toBeNull();
});

test('다른 화면(응원한 이웃의 방)에 갔다가 돌아와 다시 보이면 소식을 다시 받는다', async () => {
  const after: News = { ...NEWS, days: NEWS.days.slice(1) };
  const calls = serve([NEWS, after]);
  await renderNews();
  expect(await screen.findByText('나비')).toBeOnTheScreen();

  mockFocused = false;
  await screen.rerender(
    <SafeArea>
      <TestQuery>
        <NewsScreen />
      </TestQuery>
    </SafeArea>,
  );
  mockFocused = true;
  await screen.rerender(
    <SafeArea>
      <TestQuery>
        <NewsScreen />
      </TestQuery>
    </SafeArea>,
  );
  await act(async () => {});
  expect(requests(calls).filter((r) => r === 'GET /me/news')).toHaveLength(2);
  expect(screen.queryByText('나비')).toBeNull();
});

test('돌아가기로 앞 화면으로 간다', async () => {
  serve([NEWS]);
  await renderNews();
  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(mockRouter.back).toHaveBeenCalled();
});

describe('응원한 이웃 메뉴', () => {
  const blockButton = () => screen.getByRole('button', { name: '차단하기' });

  async function openMenu(name: string) {
    await act(async () =>
      fireEvent.press(await screen.findByRole('button', { name })),
    );
  }

  test('응원한 이웃의 「⋯」을 누르면 그 이웃의 메뉴가 열리고, 묻고 차단하면 메뉴를 닫고 그 응원 번호로 차단한 뒤 소식을 다시 받는다', async () => {
    const after: News = {
      ...NEWS,
      days: [
        {
          day: '2026-11-18',
          visitors: 2,
          guestbook: 2,
          cheers: [{ id: 30, ...DOG_BOY }],
        },
        ...NEWS.days.slice(1),
      ],
    };
    const calls = serve([NEWS, after]);
    mockConfirm.mockResolvedValue(true);
    await renderNews();
    await openMenu('나비 메뉴');

    expect(screen.getByRole('header', { name: '나비' })).toBeOnTheScreen();
    await act(() => fireEvent.press(blockButton()));

    expect(mockConfirm).toHaveBeenCalledWith(
      '나비 님을 차단할까요?',
      '서로의 건물과 방에서 빠지고, 내 방명록과 소식에서도 보이지 않아요. 상대에게는 알리지 않고, 설정의 「차단한 이웃」에서 풀 수 있어요.',
      '차단하기',
    );
    expect(requests(calls)).toEqual([
      'GET /me/news',
      'PUT /me/news/seen',
      'POST /me/blocks',
      'GET /me/news',
      'PUT /me/news/seen',
    ]);
    expect(calls[2].body).toEqual({ cheerId: 31 });
    expect(screen.queryByRole('button', { name: '차단하기' })).toBeNull();
    expect(screen.queryByText('나비')).toBeNull();
    // 다시 받은 소식에서 오늘의 응원이 1명으로 줄었다(11월 9일도 1명)
    expect(screen.getAllByText('그중 1명이 응원했어요')).toHaveLength(2);
  });

  test('확인 창에서 취소하면 차단하지 않고 메뉴가 그대로 열려 있으며, 「닫기」로 닫는다', async () => {
    const calls = serve([NEWS]);
    mockConfirm.mockResolvedValue(false);
    await renderNews();
    await openMenu('나비 메뉴');
    await act(() => fireEvent.press(blockButton()));

    expect(requests(calls)).not.toContain('POST /me/blocks');
    expect(blockButton()).toBeOnTheScreen();
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '닫기' })),
    );
    expect(screen.queryByRole('button', { name: '차단하기' })).toBeNull();
  });

  test('그 이웃을 찾을 수 없으면(404) 메뉴에 알리고 소식은 다시 받지 않으며, 닫았다 다시 열면 문구가 없다', async () => {
    const calls = serve([NEWS], 204, 404);
    mockConfirm.mockResolvedValue(true);
    await renderNews();
    await openMenu('나비 메뉴');
    await act(() => fireEvent.press(blockButton()));

    expect(screen.getByRole('alert')).toHaveTextContent(
      '이 이웃을 찾을 수 없어요. 화면을 다시 열어 주세요.',
    );
    expect(requests(calls).filter((r) => r === 'GET /me/news')).toHaveLength(1);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '닫기' })),
    );
    await openMenu('나비 메뉴');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
