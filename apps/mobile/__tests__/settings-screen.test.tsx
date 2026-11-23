// 설정 화면이 네 묶음(내 정보·앱 설정·이용 안내·계정)으로 캐릭터 꾸미기·닉네임·핸들·하루 시각·차단한 이웃·이용 규칙으로 가고(체험 계정은 핸들을 바꾸지 못한다), 문의 메일을 열고, 로그아웃하고, 확인 창 뒤에 계정을 지우는지 확인하는 테스트
import { DEFAULT_AVATARS } from '@starlit-days/pixel-art';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { Me } from '@starlit-days/shared';

import SettingsScreen from '../src/app/(tabs)/settings';
import { ApiError } from '../src/auth/api';
import { momentLabel } from '../src/auth/suspension';
import { DialogHost } from '../src/ui/dialog';
import { SafeArea } from '../test-support/safe-area';

const mockSignOut = jest.fn();
const mockDeleteAccount = jest.fn();
let mockMe: Me | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    me: mockMe,
    signOut: mockSignOut,
    deleteAccount: mockDeleteAccount,
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
  },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { push: jest.Mock };
}>('expo-router');

const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function renderScreen() {
  await render(
    <SafeArea>
      <SettingsScreen />
      <DialogHost />
    </SafeArea>,
  );
}

// 앱이 그리는 확인 창에서 「지우기」를 누른다
async function confirmDelete() {
  await fireEvent.press(button('지우기'));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDeleteAccount.mockResolvedValue(undefined);
  mockMe = {
    id: 7,
    createdAt: '2026-11-15T03:00:00.000Z',
    avatar: DEFAULT_AVATARS.m,
    nickname: '별빛',
    nicknameRemoved: false,
    suspension: null,
    rulesVersion: '2026-11-18',
    petNames: {},
    dayStartHour: 0,
    timeZone: 'Asia/Seoul',
    handle: 'user_3f9a0c7b21',
    friends: false,
    demo: null,
  };
});

test('네 묶음으로 캐릭터 꾸미기, 지금 닉네임·핸들과 하루 시각, 차단한 이웃, 이용 규칙을 보이고 그 화면으로 간다', async () => {
  await renderScreen();
  expect(
    screen.getAllByRole('header').map((node) => node.props.children),
  ).toEqual(['설정', '내 정보', '앱 설정', '이용 안내', '계정']);

  await fireEvent.press(button('캐릭터 꾸미기'));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/avatar');

  const nickname = button(/닉네임/);
  expect(nickname).toHaveTextContent('닉네임별빛');
  await fireEvent.press(nickname);
  expect(mockRouter.push).toHaveBeenLastCalledWith('/nickname');

  const handle = button(/핸들/);
  expect(handle).toHaveTextContent('핸들@user_3f9a0c7b21');
  await fireEvent.press(handle);
  expect(mockRouter.push).toHaveBeenLastCalledWith('/handle');

  await fireEvent.press(button('이용 규칙'));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/rules');

  await fireEvent.press(button('차단한 이웃'));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/blocks');

  const dayStart = button(/하루가 바뀌는 시각/);
  expect(dayStart).toHaveTextContent('하루가 바뀌는 시각자정');
  await fireEvent.press(dayStart);
  expect(mockRouter.push).toHaveBeenLastCalledWith('/day-start');

  // 하단 탭 화면이라 뒤로가기가 없다
  expect(screen.queryByRole('button', { name: '돌아가기' })).toBeNull();
});

test('체험 계정이면 맨 위 「체험판」 묶음에 시연 이웃이라는 것과 마을이 지워지는 때를 보인다', async () => {
  mockMe = { ...mockMe!, demo: { expiresAt: '2026-11-26T03:00:00.000Z' } };
  await renderScreen();
  expect(
    screen.getAllByRole('header').map((node) => node.props.children),
  ).toEqual(['설정', '체험판', '내 정보', '앱 설정', '이용 안내', '계정']);
  expect(
    screen.getByText(
      `구글 로그인 없이 둘러보는 체험 계정이에요. 이웃은 시연용으로 만든 회원이고, 이 마을은 ${momentLabel('2026-11-26T03:00:00.000Z')}에 지워져요.`,
    ),
  ).toBeOnTheScreen();
  // 핸들은 보이기만 하고 바꾸는 화면으로 가지 않는다(서버가 체험 회원의 핸들 바꾸기를 막는다)
  expect(screen.queryByRole('button', { name: /핸들/ })).toBeNull();
  expect(screen.getByText('@user_3f9a0c7b21')).toBeOnTheScreen();
  expect(screen.getByText('체험판에서는 바꿀 수 없어요')).toBeOnTheScreen();
});

test('내 정보를 받지 못했으면 「이용 안내」와 「계정」 묶음만 보인다', async () => {
  mockMe = null;
  await renderScreen();
  expect(
    screen.getAllByRole('header').map((node) => node.props.children),
  ).toEqual(['설정', '이용 안내', '계정']);
  expect(screen.queryByRole('button', { name: /핸들/ })).toBeNull();
  expect(screen.queryByRole('button', { name: '캐릭터 꾸미기' })).toBeNull();
  expect(screen.queryByRole('button', { name: /닉네임/ })).toBeNull();
  expect(screen.queryByRole('button', { name: '차단한 이웃' })).toBeNull();
  expect(button('이용 규칙')).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: /하루가 바뀌는 시각/ }),
  ).toBeNull();

  await fireEvent.press(button('로그아웃'));
  expect(mockSignOut).toHaveBeenCalled();
});

test('「문의하기」는 연락처 주소를 보이고 메일 앱을 열며, 열지 못하면 주소를 알린다', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderScreen();

  const contact = button(/문의하기/);
  expect(contact).toHaveTextContent('문의하기hello@starlitdays.com');
  await act(async () => fireEvent.press(contact));
  expect(open).toHaveBeenCalledWith('mailto:hello@starlitdays.com');
  expect(screen.queryByRole('alert')).toBeNull();

  open.mockRejectedValue(new Error('no mail app'));
  await act(async () => fireEvent.press(contact));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '메일 앱을 열지 못했어요. hello@starlitdays.com 주소로 보내 주세요.',
  );
  open.mockRestore();
});

test('내 정보를 받지 못해도 「문의하기」는 보인다', async () => {
  mockMe = null;
  await renderScreen();
  expect(button(/문의하기/)).toBeOnTheScreen();
});

test('계정 삭제는 확인 창에서 「지우기」를 눌러야 지운다', async () => {
  await renderScreen();

  await fireEvent.press(button('계정 삭제'));
  expect(screen.getByText('계정을 지울까요?')).toBeVisible();
  expect(
    screen.getByText(
      '계정과 기록이 바로 지워지고 되돌릴 수 없어요. 신고·정지 기록은 1년 동안 보관해요.',
    ),
  ).toBeVisible();
  expect(mockDeleteAccount).not.toHaveBeenCalled();

  await confirmDelete();
  expect(mockDeleteAccount).toHaveBeenCalled();
});

test('계정을 지우지 못하면 문구를 보이고 버튼을 다시 쓸 수 있다', async () => {
  mockDeleteAccount.mockRejectedValue(new ApiError(500, undefined));
  await renderScreen();

  await fireEvent.press(button('계정 삭제'));
  await confirmDelete();
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(button('계정 삭제')).toBeEnabled();
});
