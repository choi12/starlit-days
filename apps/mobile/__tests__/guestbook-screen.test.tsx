// 방명록 화면이 손님(이웃 칸 번호나 방 열쇠)과 방 주인(내 방명록)으로 글을 받아 보이고, 쓴 사람의 모습·닉네임을 누르면 그 사람 방(내 글이면 「내 방」)으로 가며, 손님은 내 글만·주인은 모든 글을 지우며,
// 「더 보기」로 앞 글을 이어 받고, 손님이 남긴 글이 맨 위에 붙고, 남기지 못한 까닭(욕설·1분 3개·24시간 50개·이웃이 바뀜·규칙 동의)을 알리며,
// 방 주인과 친구인 손님만 「비밀글」 체크로 비밀글을 남기고(친구가 끊겼으면 알리고 체크를 거둔다), 비밀글은 볼 수 있으면 자물쇠와 글, 볼 수 없으면 「비밀글이에요」 자리로 보이며,
// 방 주인은 받은 첫 쪽으로 본 시각을 남기고 화면이 다시 보이면 다시 받으며(손님은 다시 받지 않는다), 남의 글의 「⋯」 메뉴로 쓴 이웃을 차단하면 주인은 목록을 다시 받고 손님은 차단했다고만 알리는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import type {
  GuestbookEntryView,
  GuestbookPage,
  NeighborGuestbookPage,
} from '@starlit-days/shared';

import NeighborGuestbookScreen from '../src/app/guestbook/[slot]';
import MyGuestbookScreen from '../src/app/guestbook/index';
import KeyGuestbookScreen from '../src/app/rooms/[key]/guestbook';
import { mockApi } from '../test-support/mock-api';
import { TestQuery } from '../test-support/query';
import { SafeArea } from '../test-support/safe-area';

const mockReloadMe = jest.fn(async () => {});
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    withSession: (call: (token: string) => Promise<unknown>) =>
      call('session-1'),
    reloadMe: mockReloadMe,
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
// 확인 창의 답은 테스트가 정한다
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));
let mockParams: Record<string, string> = {};
// 화면이 보이는지는 테스트가 바꾼다
let mockFocused = true;
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
    push: jest.fn(),
    dismissTo: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => mockFocused,
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock; push: jest.Mock; dismissTo: jest.Mock };
}>('expo-router');

// 기기 시각은 2026-11-18 12:00(서울)이다
const NOW = Date.parse('2026-11-18T03:00:00.000Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

function entry(id: number, overrides: Partial<GuestbookEntryView> = {}) {
  return {
    id,
    avatar: { ...DEFAULT_AVATARS.f, pet: 'cat' },
    nickname: '나비',
    roomKey: `writer-key-${id}`,
    body: `글 ${id}`,
    secret: false,
    createdAt: ago(5 * 60_000),
    mine: false,
    ...overrides,
  } satisfies GuestbookEntryView;
}

const PAGE: GuestbookPage = {
  entries: [
    entry(12, { body: '오늘도 힘내요', mine: true, createdAt: ago(10_000) }),
    entry(11, {
      nickname: '콩떡',
      body: '방 예뻐요',
      createdAt: ago(3 * 3_600_000),
    }),
    entry(10, { nickname: null, body: '안녕', createdAt: ago(2 * 86_400_000) }),
  ],
  more: false,
};

type Reply =
  | GuestbookPage
  | NeighborGuestbookPage
  | GuestbookEntryView
  | [number, string?]
  | null;
// 요청마다 「메서드 경로」로 답을 찾고, 같은 요청의 답이 여럿이면 차례로 준다(마지막 답은 계속 준다).
// 배열이면 그 상태 코드와 오류 코드로 답한다
function serve(routes: Record<string, Reply[]>) {
  return mockApi((method, path) => {
    const list = routes[`${method} ${path}`];
    if (!list) return [500, {}];
    const reply = list.length > 1 ? list.shift()! : list[0];
    if (Array.isArray(reply)) return [reply[0], { error: reply[1] }];
    return reply === null ? [204] : [200, reply];
  });
}

const requests = (calls: { method: string; path: string }[]) =>
  calls.map(({ method, path }) => `${method} ${path}`);

async function renderGuest(params = { slot: '3', owner: '별빛' }) {
  mockParams = params;
  await render(
    <SafeArea>
      <TestQuery>
        <NeighborGuestbookScreen />
      </TestQuery>
    </SafeArea>,
  );
}

async function renderOwner() {
  await render(
    <SafeArea>
      <TestQuery>
        <MyGuestbookScreen />
      </TestQuery>
    </SafeArea>,
  );
}

const input = () => screen.getByLabelText('방명록 글');
const sendButton = () => screen.getByRole('button', { name: '남기기' });

async function type(text: string) {
  await fireEvent.changeText(input(), text);
}

async function send() {
  await act(() => fireEvent.press(sendButton()));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  mockConfirm.mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('손님', () => {
  test('칸 번호로 그 이웃 방의 글을 받아 주인 닉네임과 쓴 사람 닉네임·쓴 때·글을 보이고, 내 글에만 「지우기」가 있다', async () => {
    const calls = serve({ 'GET /me/neighbors/3/guestbook': [PAGE] });
    await renderGuest();

    expect(await screen.findByText('오늘도 힘내요')).toBeOnTheScreen();
    expect(screen.getByRole('header')).toHaveTextContent('방명록');
    expect(
      screen.getByText(
        '별빛의 방에 최근 30일 동안 남긴 글이에요. 방 주인과 놀러 온 이웃 모두 볼 수 있어요.',
      ),
    ).toBeOnTheScreen();
    expect(requests(calls)).toEqual(['GET /me/neighbors/3/guestbook']);
    expect(calls[0].authorization).toBe('Bearer session-1');
    expect(screen.getByText('방금')).toBeOnTheScreen();
    expect(screen.getByText('콩떡')).toBeOnTheScreen();
    expect(screen.getByText('3시간 전')).toBeOnTheScreen();
    // 닉네임을 아직 짓지 않은 이웃은 「이웃」이다
    expect(screen.getByText('이웃')).toBeOnTheScreen();
    expect(screen.getByText('2일 전')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /글 지우기$/ })).toEqual([
      screen.getByRole('button', { name: '나비의 글 지우기' }),
    ]);
    // 「⋯」 메뉴는 남의 글에만 있다
    expect(screen.getAllByRole('button', { name: /글 메뉴$/ })).toEqual([
      screen.getByRole('button', { name: '콩떡의 글 메뉴' }),
      screen.getByRole('button', { name: '이웃의 글 메뉴' }),
    ]);
    // 아래 떠 있는 판에서 쓴다. 친구가 아니면 「비밀글」 체크가 없다
    expect(screen.getByText('방명록 남기기')).toBeOnTheScreen();
    expect(input()).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  test('방 주인과 친구면 「비밀글」 체크와 안내가 있고, 체크해 남기면 비밀글로 보내 자물쇠와 함께 붙이며 남긴 뒤에도 체크가 그대로다', async () => {
    const written = entry(13, {
      body: '우리끼리 비밀',
      secret: true,
      mine: true,
      createdAt: ago(0),
    });
    const calls = serve({
      'GET /me/neighbors/3/guestbook': [{ ...PAGE, friend: true }],
      'POST /me/neighbors/3/guestbook': [written],
    });
    await renderGuest();
    expect(
      await screen.findByText(/비밀글로 남기면 방 주인과 나만 봐요\.$/),
    ).toBeOnTheScreen();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.queryByLabelText('비밀글')).toBeNull();

    await fireEvent.press(screen.getByRole('checkbox'));
    await type('우리끼리 비밀');
    await send();

    expect(calls[1].body).toEqual({ body: '우리끼리 비밀', secret: true });
    expect(screen.getByText('우리끼리 비밀')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('비밀글')).toHaveLength(1);
    expect(input()).toHaveDisplayValue('');
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  test('그 사이 친구가 끊겨 비밀글을 남기지 못하면 알리고 체크를 거두며, 다음 글은 보통 글로 보낸다', async () => {
    const written = entry(13, { body: '안녕', mine: true });
    const calls = serve({
      'GET /me/neighbors/3/guestbook': [{ ...PAGE, friend: true }],
      'POST /me/neighbors/3/guestbook': [[409, 'not-friends'], written],
    });
    await renderGuest();
    await fireEvent.press(await screen.findByRole('checkbox'));
    await type('안녕');
    await send();

    expect(screen.getByRole('alert')).toHaveTextContent(
      '이제 친구가 아니라서 비밀글을 남길 수 없어요.',
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/비밀글로 남기면/)).toBeNull();
    await send();
    expect(calls[2].body).toEqual({ body: '안녕', secret: false });
  });

  test('볼 수 없는 비밀글은 쓴 사람과 「비밀글이에요」 자리만 있고 지우기·메뉴가 없으며, 모습을 누르면 쓴 사람의 방으로 간다', async () => {
    serve({
      'GET /me/neighbors/3/guestbook': [
        {
          entries: [
            entry(21, { body: '내 비밀', secret: true, mine: true }),
            entry(20, { nickname: '콩떡', body: null, secret: true }),
          ],
          more: false,
          friend: false,
        },
      ],
    });
    await renderGuest();

    expect(await screen.findByText('비밀글이에요')).toBeOnTheScreen();
    // 내가 쓴 비밀글은 글과 자물쇠가 보인다
    expect(screen.getByText('내 비밀')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('비밀글')).toHaveLength(1);
    expect(screen.getByText('콩떡')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: '콩떡의 글 지우기' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /글 메뉴$/ })).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: '콩떡의 방 가기' }),
    );
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/rooms/[key]',
      params: { key: 'writer-key-20' },
    });
  });

  test('남의 글로 쓴 이웃을 차단하면 그 글 번호로 차단하고, 이 방의 글은 그대로 둔 채 차단했다고 알린다', async () => {
    const calls = serve({
      'GET /me/neighbors/3/guestbook': [PAGE],
      'POST /me/blocks': [null],
    });
    await renderGuest();
    await act(async () =>
      fireEvent.press(
        await screen.findByRole('button', { name: '콩떡의 글 메뉴' }),
      ),
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '차단하기' })),
    );

    expect(mockConfirm).toHaveBeenCalledWith(
      '콩떡 님을 차단할까요?',
      expect.any(String),
      '차단하기',
    );
    expect(requests(calls)).toEqual([
      'GET /me/neighbors/3/guestbook',
      'POST /me/blocks',
    ]);
    expect(calls[1].body).toEqual({ guestbookEntryId: 11 });
    expect(screen.getByRole('alert')).toHaveTextContent(
      '콩떡 님을 차단했어요. 이 방명록은 방 주인의 것이라 글은 그대로 보여요.',
    );
    expect(screen.getByText('방 예뻐요')).toBeOnTheScreen();
  });

  test('방 주인이 닉네임을 아직 짓지 않았으면 「이웃의 방」이라 부른다', async () => {
    serve({ 'GET /me/neighbors/3/guestbook': [PAGE] });
    await renderGuest({ slot: '3', owner: '' });
    expect(
      await screen.findByText(/^이웃의 방에 최근 30일 동안 남긴 글이에요/),
    ).toBeOnTheScreen();
  });

  test('글이 없으면 첫 글을 남겨 보라고 한다', async () => {
    serve({ 'GET /me/neighbors/3/guestbook': [{ entries: [], more: false }] });
    await renderGuest();
    expect(
      await screen.findByText('아직 남긴 글이 없어요. 첫 글을 남겨 보세요.'),
    ).toBeOnTheScreen();
  });

  test('남긴 글 수를 세고, 한 줄로 맞춘 글을 보내 맨 위에 붙이고 입력 칸을 비운다', async () => {
    const written = entry(13, {
      body: '또 올게요 :)',
      mine: true,
      createdAt: ago(0),
    });
    const calls = serve({
      'GET /me/neighbors/3/guestbook': [PAGE],
      'POST /me/neighbors/3/guestbook': [written],
    });
    await renderGuest();
    await screen.findByText('오늘도 힘내요');
    expect(sendButton()).toBeDisabled();

    await type('  또 올게요\n:)  ');
    expect(screen.getByText('8/50')).toBeOnTheScreen();
    await send();

    expect(requests(calls)).toEqual([
      'GET /me/neighbors/3/guestbook',
      'POST /me/neighbors/3/guestbook',
    ]);
    expect(calls[1].body).toEqual({ body: '또 올게요 :)', secret: false });
    const bodies = screen
      .getAllByText(/^(또 올게요|오늘도 힘내요|방 예뻐요|안녕)/)
      .map((node) => node.props.children);
    expect(bodies).toEqual([
      '또 올게요 :)',
      '오늘도 힘내요',
      '방 예뻐요',
      '안녕',
    ]);
    expect(input()).toHaveDisplayValue('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('50자를 넘으면 글자 수가 오류 색이 되고, 보내지 않고 알린다', async () => {
    const calls = serve({ 'GET /me/neighbors/3/guestbook': [PAGE] });
    await renderGuest();
    await screen.findByText('오늘도 힘내요');

    // 이모지 하나는 한 글자다
    await type('가'.repeat(49) + '🌟');
    expect(screen.getByText('50/50')).toBeOnTheScreen();
    await type('가'.repeat(50) + '🌟');
    expect(screen.getByText('51/50')).toBeOnTheScreen();
    await send();

    expect(screen.getByRole('alert')).toHaveTextContent(
      '50자까지 남길 수 있어요.',
    );
    expect(requests(calls)).toEqual(['GET /me/neighbors/3/guestbook']);
  });

  test.each([
    [
      'banned-word',
      400,
      '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 남겨 주세요.',
    ],
    ['too-fast', 429, '조금 천천히 남겨 주세요. 1분에 3개까지 남길 수 있어요.'],
    [
      'daily-limit',
      429,
      '오늘은 더 남길 수 없어요. 24시간에 50개까지 남길 수 있어요.',
    ],
    [
      'not-found',
      404,
      '이 이웃은 이제 건물에 없어요. 건물로 돌아가 다시 골라 주세요.',
    ],
    [undefined, 429, '시도가 너무 많아요. 1분 뒤 다시 해 주세요.'],
    [undefined, 500, '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.'],
  ])(
    '남기지 못하면(%s %i) 알리고 쓴 글을 그대로 둔다',
    async (code, status, message) => {
      serve({
        'GET /me/neighbors/3/guestbook': [PAGE],
        'POST /me/neighbors/3/guestbook': [[status, code]],
      });
      await renderGuest();
      await screen.findByText('오늘도 힘내요');
      await type('안녕하세요');
      await send();

      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(input()).toHaveDisplayValue('안녕하세요');
      expect(mockReloadMe).not.toHaveBeenCalled();
    },
  );

  test('지금 판의 이용 규칙에 동의하지 않았으면 내 정보를 다시 받아 동의 화면으로 가게 한다', async () => {
    serve({
      'GET /me/neighbors/3/guestbook': [PAGE],
      'POST /me/neighbors/3/guestbook': [[409, 'rules-required']],
    });
    await renderGuest();
    await screen.findByText('오늘도 힘내요');
    await type('안녕하세요');
    await send();

    expect(mockReloadMe).toHaveBeenCalledTimes(1);
    // 앱에 든 판이 옛것이라 화면이 바뀌지 않으면 업데이트를 안내한다
    expect(screen.getByRole('alert')).toHaveTextContent(
      '이용 규칙이 바뀌었어요. 앱을 업데이트한 뒤 다시 해 주세요.',
    );
  });

  test('그 칸에 이웃이 없으면 건물로 돌아가 다시 고르라고 알리고 입력 칸을 두지 않는다', async () => {
    serve({ 'GET /me/neighbors/3/guestbook': [[404, 'not-found']] });
    await renderGuest();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이 이웃은 이제 건물에 없어요. 건물로 돌아가 다시 골라 주세요.',
    );
    expect(screen.queryByLabelText('방명록 글')).toBeNull();
  });

  test('열쇠로 연 방은 그 열쇠로 글을 받고 남긴다', async () => {
    const written = entry(13, { body: '놀러 왔어요', mine: true });
    const calls = serve({
      'GET /rooms/abcdefghijklmnop/guestbook': [PAGE],
      'POST /rooms/abcdefghijklmnop/guestbook': [written],
    });
    mockParams = { key: 'abcdefghijklmnop', owner: '별빛' };
    await render(
      <SafeArea>
        <TestQuery>
          <KeyGuestbookScreen />
        </TestQuery>
      </SafeArea>,
    );
    expect(
      await screen.findByText(/^별빛의 방에 최근 30일 동안 남긴 글이에요/),
    ).toBeOnTheScreen();
    await type('놀러 왔어요');
    await send();

    expect(requests(calls)).toEqual([
      'GET /rooms/abcdefghijklmnop/guestbook',
      'POST /rooms/abcdefghijklmnop/guestbook',
    ]);
    expect(calls[1].body).toEqual({ body: '놀러 왔어요', secret: false });
    expect(screen.getByText('놀러 왔어요')).toBeOnTheScreen();
  });

  test('열쇠로 연 방의 이웃이 탈퇴했거나 차단했으면 지금 열 수 없다고 알린다', async () => {
    serve({ 'GET /rooms/abcdefghijklmnop/guestbook': [[404, 'not-found']] });
    mockParams = { key: 'abcdefghijklmnop', owner: '별빛' };
    await render(
      <SafeArea>
        <TestQuery>
          <KeyGuestbookScreen />
        </TestQuery>
      </SafeArea>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이 이웃의 방은 지금 열 수 없어요.',
    );
    expect(screen.queryByLabelText('방명록 글')).toBeNull();
  });

  test('남의 글은 모습·닉네임을 누르면 쓴 사람의 방을 열쇠로 열고, 내 글은 「내 방」 탭으로 간다', async () => {
    serve({ 'GET /me/neighbors/3/guestbook': [PAGE] });
    await renderGuest();

    await fireEvent.press(
      await screen.findByRole('button', { name: '콩떡의 방 가기' }),
    );
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/rooms/[key]',
      params: { key: 'writer-key-11' },
    });
    // 닉네임을 아직 짓지 않은 이웃도 닉네임 자리(「이웃」)를 눌러 간다
    await fireEvent.press(screen.getByText('이웃'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/rooms/[key]',
      params: { key: 'writer-key-10' },
    });
    expect(mockRouter.push).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByRole('button', { name: '내 방 가기' }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
  });

  test('다른 화면에 갔다가 돌아와 다시 보여도 다시 받지 않는다(남의 방명록은 차단해도 글이 그대로다)', async () => {
    const calls = serve({ 'GET /me/neighbors/3/guestbook': [PAGE] });
    await renderGuest();
    await screen.findByText('오늘도 힘내요');
    for (const focused of [false, true]) {
      mockFocused = focused;
      await screen.rerender(
        <SafeArea>
          <TestQuery>
            <NeighborGuestbookScreen />
          </TestQuery>
        </SafeArea>,
      );
      // 다른 화면(글쓴이의 방)에 머무는 동안 쓰지 않는 캐시를 지우는 타이머가 돌 시간을 둔다
      if (!focused)
        await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    }
    await act(async () => {});
    expect(requests(calls)).toEqual(['GET /me/neighbors/3/guestbook']);
  });

  test('돌아가기로 이웃 방으로 돌아간다', async () => {
    serve({ 'GET /me/neighbors/3/guestbook': [PAGE] });
    await renderGuest();
    await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('방 주인', () => {
  test('내 방명록을 받아 모든 글에 「지우기」를 두고 입력 칸은 없다', async () => {
    const calls = serve({
      'GET /me/guestbook': [
        { ...PAGE, entries: PAGE.entries.map((e) => ({ ...e, mine: false })) },
      ],
      'PUT /me/guestbook/seen': [null],
    });
    await renderOwner();

    expect(await screen.findByText('오늘도 힘내요')).toBeOnTheScreen();
    expect(screen.getByRole('header')).toHaveTextContent('내 방명록');
    expect(requests(calls)).toEqual([
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
    ]);
    expect(screen.getAllByRole('button', { name: /글 지우기$/ })).toHaveLength(
      3,
    );
    expect(screen.getAllByRole('button', { name: /글 메뉴$/ })).toHaveLength(3);
    expect(screen.queryByLabelText('방명록 글')).toBeNull();
    expect(screen.queryByText('방명록 남기기')).toBeNull();
  });

  test('친구가 남긴 비밀글은 자물쇠와 글이 보이고 다른 글처럼 지우기와 메뉴가 있다', async () => {
    serve({
      'GET /me/guestbook': [
        {
          entries: [
            entry(30, { nickname: '콩떡', body: '친구 비밀', secret: true }),
          ],
          more: false,
        },
      ],
      'PUT /me/guestbook/seen': [null],
    });
    await renderOwner();

    expect(await screen.findByText('친구 비밀')).toBeOnTheScreen();
    expect(
      screen.getByText(/비밀글은 쓴 친구와 나만 봐요\./),
    ).toBeOnTheScreen();
    expect(screen.getAllByLabelText('비밀글')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: '콩떡의 글 지우기' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '콩떡의 글 메뉴' }),
    ).toBeOnTheScreen();
  });

  test('글쓴이의 모습을 누르면 그 이웃의 방을 열쇠로 연다', async () => {
    serve({
      'GET /me/guestbook': [
        { ...PAGE, entries: PAGE.entries.map((e) => ({ ...e, mine: false })) },
      ],
      'PUT /me/guestbook/seen': [null],
    });
    await renderOwner();
    await fireEvent.press(
      await screen.findByRole('button', { name: '나비의 방 가기' }),
    );
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/rooms/[key]',
      params: { key: 'writer-key-12' },
    });
  });

  test('글쓴이의 방에 갔다가 돌아와 다시 보이면 첫 쪽부터 다시 받는다(그 방에서 차단한 이웃의 글이 빠진다)', async () => {
    const mine = PAGE.entries.map((e) => ({ ...e, mine: false }));
    const calls = serve({
      'GET /me/guestbook': [
        { entries: mine, more: false },
        { entries: mine.slice(1), more: false },
      ],
      'PUT /me/guestbook/seen': [null],
    });
    await renderOwner();
    expect(await screen.findByText('오늘도 힘내요')).toBeOnTheScreen();
    for (const focused of [false, true]) {
      mockFocused = focused;
      await screen.rerender(
        <SafeArea>
          <TestQuery>
            <MyGuestbookScreen />
          </TestQuery>
        </SafeArea>,
      );
    }
    await act(async () => {});
    expect(
      requests(calls).filter((r) => r === 'GET /me/guestbook'),
    ).toHaveLength(2);
    expect(screen.queryByText('오늘도 힘내요')).toBeNull();
  });

  test('글로 쓴 이웃을 차단하면 그 이웃의 글이 빠진 목록을 다시 받는다', async () => {
    const others = PAGE.entries.map((e) => ({ ...e, mine: false }));
    const calls = serve({
      'GET /me/guestbook': [
        { ...PAGE, entries: others },
        { ...PAGE, entries: others.filter(({ id }) => id !== 11) },
      ],
      'PUT /me/guestbook/seen': [null],
      'POST /me/blocks': [null],
    });
    await renderOwner();
    await act(async () =>
      fireEvent.press(
        await screen.findByRole('button', { name: '콩떡의 글 메뉴' }),
      ),
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '차단하기' })),
    );

    expect(requests(calls)).toEqual([
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
      'POST /me/blocks',
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
    ]);
    expect(calls[2].body).toEqual({ guestbookEntryId: 11 });
    expect(screen.queryByText('방 예뻐요')).toBeNull();
    expect(screen.getByText('오늘도 힘내요')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('글이 없으면 이웃이 남기면 모인다고 하고, 본 시각은 남기지 않는다', async () => {
    const calls = serve({
      'GET /me/guestbook': [{ entries: [], more: false }],
      'PUT /me/guestbook/seen': [null],
    });
    await renderOwner();
    expect(
      await screen.findByText(
        '아직 받은 글이 없어요. 이웃이 내 방에 글을 남기면 여기에 모여요.',
      ),
    ).toBeOnTheScreen();
    expect(requests(calls)).toEqual(['GET /me/guestbook']);
  });

  test('받은 첫 쪽에서 가장 늦게 쓴 글의 시각을 본 시각으로 남긴다(첫 글이 가장 늦지 않아도)', async () => {
    const calls = serve({
      'GET /me/guestbook': [
        {
          entries: [
            entry(12, { createdAt: ago(20_000) }),
            entry(11, { createdAt: ago(10_000) }),
            entry(10, { createdAt: ago(86_400_000) }),
          ],
          more: false,
        },
      ],
      'PUT /me/guestbook/seen': [null],
    });
    await renderOwner();
    await screen.findByText('글 12');

    expect(requests(calls)).toEqual([
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
    ]);
    expect(calls[1].body).toEqual({ latest: ago(10_000) });
    expect(calls[1].authorization).toBe('Bearer session-1');
  });

  test('본 시각을 남기지 못해도 알리지 않는다', async () => {
    const calls = serve({
      'GET /me/guestbook': [PAGE],
      'PUT /me/guestbook/seen': [[500]],
    });
    await renderOwner();
    expect(await screen.findByText('오늘도 힘내요')).toBeOnTheScreen();
    expect(requests(calls)).toEqual([
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('묻고 지우면 목록에서 빼고, 취소하면 지우지 않는다', async () => {
    const calls = serve({
      'GET /me/guestbook': [PAGE],
      'PUT /me/guestbook/seen': [null],
      'DELETE /guestbook-entries/11': [null],
    });
    await renderOwner();
    await screen.findByText('방 예뻐요');

    mockConfirm.mockResolvedValueOnce(false);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '콩떡의 글 지우기' })),
    );
    expect(screen.getByText('방 예뻐요')).toBeOnTheScreen();

    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '콩떡의 글 지우기' })),
    );
    expect(mockConfirm).toHaveBeenLastCalledWith(
      '이 글을 지울까요?',
      '지운 글은 되돌릴 수 없어요.',
      '지우기',
    );
    expect(requests(calls)).toEqual([
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
      'DELETE /guestbook-entries/11',
    ]);
    expect(screen.queryByText('방 예뻐요')).toBeNull();
    expect(screen.getByText('오늘도 힘내요')).toBeOnTheScreen();
  });

  test('이미 지운 글이면 목록에서 빼기만 하고, 지우지 못하면 알리고 그대로 둔다', async () => {
    serve({
      'GET /me/guestbook': [PAGE],
      'DELETE /guestbook-entries/11': [[404, 'not-found']],
      'DELETE /guestbook-entries/10': [[500]],
    });
    await renderOwner();
    await screen.findByText('방 예뻐요');

    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '콩떡의 글 지우기' })),
    );
    expect(screen.queryByText('방 예뻐요')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '이웃의 글 지우기' })),
    );
    expect(screen.getByText('안녕')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent(
      '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
    );
  });

  test('「더 보기」로 마지막 글 앞의 글을 이어 붙이고(본 시각은 다시 남기지 않는다), 더 없으면 버튼을 뺀다', async () => {
    const calls = serve({
      'GET /me/guestbook': [{ ...PAGE, more: true }],
      'PUT /me/guestbook/seen': [null],
      'GET /me/guestbook?before=10': [
        { entries: [entry(9, { body: '앞 글' })], more: false },
      ],
    });
    await renderOwner();
    await screen.findByText('안녕');

    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '더 보기' })),
    );
    expect(requests(calls)).toEqual([
      'GET /me/guestbook',
      'PUT /me/guestbook/seen',
      'GET /me/guestbook?before=10',
    ]);
    expect(screen.getByText('앞 글')).toBeOnTheScreen();
    expect(screen.getByText('오늘도 힘내요')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull();
  });

  test('받지 못하면 알리고 다시 불러오기로 다시 받는다', async () => {
    serve({ 'GET /me/guestbook': [[500], PAGE] });
    await renderOwner();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: '다시 불러오기' })),
    );
    expect(await screen.findByText('오늘도 힘내요')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
