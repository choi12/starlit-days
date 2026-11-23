// 다른 회원 「⋯」 메뉴의 신고 흐름(사유 고르기, 보낸 뒤 차단할지 묻기, 실패 안내, 다시 열면 처음 메뉴)과
// 친구 화면의 친구에게만 있는 「친구 끊기」(확인 창, 이미 끊긴 친구, 실패 안내)를 확인하는 테스트
import { REPORT_REASON_LABELS, REPORT_REASONS } from '@starlit-days/shared';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { type MenuMember, MemberMenu } from '../src/blocks/member-menu';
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
const mockConfirm = jest.fn();
jest.mock('../src/ui/confirm', () => ({
  confirm: (...args: unknown[]) => mockConfirm(...args),
}));

const onClose = jest.fn();
const onBlocked = jest.fn();
const ROOM_OWNER: MenuMember = { name: '별빛', target: { slot: 2 } };
const WRITER: MenuMember = { name: '달빛', target: { guestbookEntryId: 41 } };

const button = (name: string) => screen.getByRole('button', { name });

// 신고는 report 상태 코드(429는 daily-limit, 404는 not-found)로, 차단은 늘 204로 답하는 가짜 서버
function serve(report = 204) {
  return mockApi((_method, path) =>
    path === '/me/reports'
      ? [
          report,
          report === 204
            ? undefined
            : { error: report === 429 ? 'daily-limit' : 'not-found' },
        ]
      : [204],
  );
}

async function renderMenu(member: MenuMember | null) {
  await render(
    <SafeArea>
      <TestQuery>
        <MemberMenu member={member} onClose={onClose} onBlocked={onBlocked} />
      </TestQuery>
    </SafeArea>,
  );
}

async function rerenderMenu(member: MenuMember | null) {
  await screen.rerender(
    <SafeArea>
      <TestQuery>
        <MemberMenu member={member} onClose={onClose} onBlocked={onBlocked} />
      </TestQuery>
    </SafeArea>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('「신고하기」를 누르면 사유 7개가 나오고, 고르면 그 자리와 사유로 신고한 뒤 차단할지 묻는다', async () => {
  const calls = serve();
  await renderMenu(ROOM_OWNER);
  expect(button('신고하기')).toBeOnTheScreen();
  expect(button('차단하기')).toBeOnTheScreen();

  await fireEvent.press(button('신고하기'));
  expect(
    screen.getByText('이 닉네임이 어긴 이용 규칙을 골라 주세요.'),
  ).toBeOnTheScreen();
  for (const reason of REPORT_REASONS)
    expect(button(REPORT_REASON_LABELS[reason])).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '차단하기' })).toBeNull();

  await act(async () => fireEvent.press(button('괴롭힘·위협')));
  expect(calls).toEqual([
    {
      method: 'POST',
      path: '/me/reports',
      authorization: 'Bearer session-1',
      body: { slot: 2, reason: 'harassment' },
    },
  ]);
  expect(
    screen.getByText('신고했어요. 확인한 뒤 규칙에 따라 조치해요.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('별빛 님을 차단할까요?')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '괴롭힘·위협' })).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test('신고한 뒤 「차단하기」는 확인 창을 거쳐 같은 자리로 차단하고 메뉴를 닫는다', async () => {
  const calls = serve();
  mockConfirm.mockResolvedValue(true);
  await renderMenu(ROOM_OWNER);
  await fireEvent.press(button('신고하기'));
  await act(async () => fireEvent.press(button('욕설·비하')));

  await act(async () => fireEvent.press(button('차단하기')));
  expect(mockConfirm).toHaveBeenCalledWith(
    '별빛 님을 차단할까요?',
    expect.any(String),
    '차단하기',
  );
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['/me/reports', { slot: 2, reason: 'abuse' }],
    ['/me/blocks', { slot: 2 }],
  ]);
  expect(onClose).toHaveBeenCalled();
  expect(onBlocked).toHaveBeenCalledWith(ROOM_OWNER);
});

test('방명록 글은 글이 어긴 규칙을 묻고 그 글 번호로 신고한다', async () => {
  const calls = serve();
  await renderMenu(WRITER);
  await fireEvent.press(button('신고하기'));
  expect(
    screen.getByText('이 글이 어긴 이용 규칙을 골라 주세요.'),
  ).toBeOnTheScreen();

  await act(async () => fireEvent.press(button('개인정보')));
  expect(calls[0].body).toEqual({
    guestbookEntryId: 41,
    reason: 'personal-info',
  });
});

test('24시간 한도를 넘었거나 그 이웃을 찾을 수 없으면 사유 목록에 알린다', async () => {
  serve(429);
  await renderMenu(ROOM_OWNER);
  await fireEvent.press(button('신고하기'));
  await act(async () => fireEvent.press(button('광고·도배')));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '24시간 동안 보낼 수 있는 신고를 모두 보냈어요. 나중에 다시 해 주세요.',
  );
  expect(button('광고·도배')).toBeEnabled();

  serve(404);
  await act(async () => fireEvent.press(button('사칭')));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '이 이웃을 찾을 수 없어요. 화면을 다시 열어 주세요.',
  );
  expect(screen.queryByText(/신고했어요/)).toBeNull();
});

test('닫았다가 다른 이웃으로 다시 열면 처음 메뉴부터다', async () => {
  serve();
  await renderMenu(ROOM_OWNER);
  await fireEvent.press(button('신고하기'));
  await act(async () => fireEvent.press(button('불법')));
  expect(screen.getByText(/신고했어요/)).toBeOnTheScreen();

  await rerenderMenu(null);
  await rerenderMenu({ ...WRITER });
  expect(button('신고하기')).toBeOnTheScreen();
  expect(screen.queryByText(/신고했어요/)).toBeNull();
});

describe('친구 끊기', () => {
  const FRIEND: MenuMember = {
    name: '별빛',
    target: { roomKey: 'abcdefghijklmnop' },
  };
  const onUnfriended = jest.fn();

  // 친구 끊기는 unfriend 상태 코드로, 나머지는 204로 답하는 가짜 서버
  function serveUnfriend(unfriend = 204) {
    return mockApi((_method, path) =>
      path.startsWith('/me/friends/')
        ? [unfriend, unfriend === 204 ? undefined : { error: 'boom' }]
        : [204],
    );
  }

  async function renderFriendMenu(member: MenuMember | null = FRIEND) {
    await render(
      <SafeArea>
        <TestQuery>
          <MemberMenu
            member={member}
            onClose={onClose}
            onBlocked={onBlocked}
            onUnfriended={onUnfriended}
          />
        </TestQuery>
      </SafeArea>,
    );
  }

  test('끊은 뒤 부를 함수를 넘기면 방 열쇠로 가리킨 회원에게만 「친구 끊기」가 맨 위에 있다', async () => {
    await renderFriendMenu();
    const buttons = screen.getAllByRole('button');
    expect(buttons.indexOf(button('친구 끊기'))).toBeGreaterThanOrEqual(0);
    expect(buttons.indexOf(button('친구 끊기'))).toBeLessThan(
      buttons.indexOf(button('신고하기')),
    );
    await screen.unmount();

    // 끊은 뒤 부를 함수가 없으면(다른 화면) 친구여도 없다
    await renderMenu(FRIEND);
    expect(screen.queryByRole('button', { name: '친구 끊기' })).toBeNull();
    await screen.unmount();

    // 열쇠가 아닌 자리는 가리킬 친구가 없다
    await renderFriendMenu(ROOM_OWNER);
    expect(screen.queryByRole('button', { name: '친구 끊기' })).toBeNull();
  });

  test('확인 창을 거쳐 그 열쇠로 끊고 메뉴를 닫는다', async () => {
    const calls = serveUnfriend();
    mockConfirm.mockResolvedValue(true);
    await renderFriendMenu();

    await act(() => fireEvent.press(button('친구 끊기')));
    expect(mockConfirm).toHaveBeenCalledWith(
      '별빛 님과 친구를 끊을까요?',
      '서로의 친구 목록에서 빠져요. 상대에게는 알리지 않아요.',
      '끊기',
    );
    expect(calls).toEqual([
      {
        method: 'DELETE',
        path: '/me/friends/abcdefghijklmnop',
        authorization: 'Bearer session-1',
        body: undefined,
      },
    ]);
    expect(onClose).toHaveBeenCalled();
    expect(onUnfriended).toHaveBeenCalledWith(FRIEND);
  });

  test('확인 창에서 취소하면 끊지 않고 메뉴가 그대로다', async () => {
    const calls = serveUnfriend();
    mockConfirm.mockResolvedValue(false);
    await renderFriendMenu();

    await act(() => fireEvent.press(button('친구 끊기')));
    expect(calls).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
    expect(onUnfriended).not.toHaveBeenCalled();
  });

  test('다른 기기에서 먼저 끊었으면(404) 끊은 것과 같고, 끊지 못하면 알리고 메뉴가 그대로다', async () => {
    serveUnfriend(404);
    mockConfirm.mockResolvedValue(true);
    await renderFriendMenu();
    await act(() => fireEvent.press(button('친구 끊기')));
    expect(onUnfriended).toHaveBeenCalledWith(FRIEND);
    await screen.unmount();
    jest.clearAllMocks();

    serveUnfriend(500);
    mockConfirm.mockResolvedValue(true);
    await renderFriendMenu();
    await act(() => fireEvent.press(button('친구 끊기')));
    expect(screen.getByRole('alert')).toHaveTextContent(
      '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(onUnfriended).not.toHaveBeenCalled();
    expect(button('친구 끊기')).toBeEnabled();
  });
});
