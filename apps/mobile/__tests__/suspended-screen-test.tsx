// 정지 화면이 끝나는 때와 어긴 규칙을 보이고, 문의 메일·로그아웃·확인 창 뒤 계정 삭제를 하며, 앱이 다시 앞으로 오면 내 정보를 다시 받는지 확인하는 테스트
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  Alert,
  type AlertButton,
  AppState,
  type AppStateStatus,
  Linking,
} from 'react-native';

import SuspendedScreen from '../src/app/suspended';
import { ApiError, type Me } from '../src/auth/api';

const mockSignOut = jest.fn();
const mockDeleteAccount = jest.fn();
const mockReloadMe = jest.fn();
let mockMe: Me | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    me: mockMe,
    signOut: mockSignOut,
    deleteAccount: mockDeleteAccount,
    reloadMe: mockReloadMe,
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));

const button = (name: string | RegExp) => screen.getByRole('button', { name });

// 확인 창에서 「지우기」를 누른다
async function confirmDelete() {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as
    AlertButton[] | undefined;
  const destructive = buttons?.find(({ style }) => style === 'destructive');
  await act(async () => destructive?.onPress?.());
}

// 기기 시간대와 상관없이 기기 시각으로 「12월 18일 오후 5시 38분」이 되는 때
const ENDS_AT = new Date(2026, 11, 18, 17, 38).toISOString();

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.useFakeTimers({ now: new Date(2026, 10, 18, 12) });
  mockDeleteAccount.mockResolvedValue(undefined);
  mockReloadMe.mockResolvedValue(undefined);
  mockMe = {
    id: 7,
    createdAt: '2026-11-15T03:00:00.000Z',
    suspension: { endsAt: ENDS_AT, reason: 'harassment' },
    avatar: DEFAULT_AVATARS.m,
    nickname: '별빛',
    nicknameRemoved: false,
    rulesVersion: '2026-11-18',
    petNames: {},
    dayStartHour: 0,
    timeZone: 'Asia/Seoul',
    handle: 'user_3f9a0c7b21',
    friends: false,
    demo: null,
  };
});

afterEach(() => {
  jest.useRealTimers();
});

test('끝나는 때와 어긴 이용 규칙, 문의 안내를 보인다', async () => {
  await render(<SuspendedScreen />);
  expect(screen.getByRole('header')).toHaveTextContent('앱 이용이 정지됐어요');
  expect(
    screen.getByText(
      '이용 규칙을 어겨 12월 18일 오후 5시 38분까지 앱을 쓸 수 없어요.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('다른 회원을 괴롭히거나 겁주는 말'),
  ).toBeOnTheScreen();
  expect(button(/문의하기/)).toHaveTextContent('문의하기hello@starlitdays.com');
});

test('「문의하기」는 메일 앱을 열고, 열지 못하면 주소를 알린다', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<SuspendedScreen />);

  await act(async () => fireEvent.press(button(/문의하기/)));
  expect(open).toHaveBeenCalledWith('mailto:hello@starlitdays.com');

  open.mockRejectedValue(new Error('no mail app'));
  await act(async () => fireEvent.press(button(/문의하기/)));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '메일 앱을 열지 못했어요. hello@starlitdays.com 주소로 보내 주세요.',
  );
  open.mockRestore();
});

test('로그아웃한다', async () => {
  await render(<SuspendedScreen />);
  await fireEvent.press(button('로그아웃'));
  expect(mockSignOut).toHaveBeenCalled();
});

test('계정 삭제는 다시 가입을 막는다는 확인 창에서 「지우기」를 눌러야 지운다', async () => {
  await render(<SuspendedScreen />);

  await fireEvent.press(button('계정 삭제'));
  expect(Alert.alert).toHaveBeenCalledWith(
    '계정을 지울까요?',
    '계정과 기록이 바로 지워지고 되돌릴 수 없어요. 정지가 끝날 때까지 같은 구글 계정으로 다시 가입할 수 없어요.',
    expect.any(Array),
    expect.anything(),
  );
  expect(mockDeleteAccount).not.toHaveBeenCalled();
  await confirmDelete();
  expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
});

test('계정을 지우지 못하면 문구를 보이고 버튼을 다시 쓸 수 있다', async () => {
  mockDeleteAccount.mockRejectedValue(new ApiError(500, undefined));
  await render(<SuspendedScreen />);

  await fireEvent.press(button('계정 삭제'));
  await confirmDelete();
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(button('계정 삭제')).toBeEnabled();
});

test('앱이 다시 앞으로 오면 내 정보를 다시 받는다', async () => {
  let listener: ((state: AppStateStatus) => void) | undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    listener = handler;
    return { remove: jest.fn() };
  });
  await render(<SuspendedScreen />);

  await act(async () => listener?.('background'));
  expect(mockReloadMe).not.toHaveBeenCalled();
  await act(async () => listener?.('active'));
  expect(mockReloadMe).toHaveBeenCalledTimes(1);
});
