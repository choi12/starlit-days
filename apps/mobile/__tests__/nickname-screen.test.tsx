// 닉네임 화면이 가입 흐름에서는 이용 규칙을 보여 주고 동의 체크 뒤 동의 → 닉네임 순서로 저장해 다음 화면으로 가고,
// 규칙의 판이 바뀌면 지은 닉네임을 채워 다시 동의받고, 설정에서 열면 닉네임만 바꿔 뒤로 가며, 규칙에 맞지 않거나 서버가 받지 않으면 알리는지 확인하는 테스트
import { type Me, RULES, RULES_VERSION } from '@starlit-days/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';

import NicknameScreen from '../src/app/nickname';
import { ApiError } from '../src/auth/api';
import type { AuthStatus } from '../src/auth/auth-context';
import { SafeArea } from '../test-support/safe-area';

const mockAgreeToRules = jest.fn();
const mockSaveNickname = jest.fn();
let mockStatus: AuthStatus = 'needs-nickname';
let mockMe: Me | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: mockStatus,
    me: mockMe,
    agreeToRules: mockAgreeToRules,
    saveNickname: mockSaveNickname,
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    replace: jest.fn(),
    back: jest.fn(),
  },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { replace: jest.Mock; back: jest.Mock };
}>('expo-router');

const button = (name: string) => screen.getByRole('button', { name });
const input = () => screen.getByLabelText('닉네임');

async function renderScreen() {
  await render(
    <SafeArea>
      <NicknameScreen />
    </SafeArea>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAgreeToRules.mockResolvedValue(undefined);
  mockSaveNickname.mockResolvedValue(undefined);
  mockStatus = 'needs-nickname';
  // 모습을 막 고른 회원
  mockMe = {
    id: 7,
    createdAt: '2026-11-15T03:00:00.000Z',
    avatar: null,
    nickname: null,
    nicknameRemoved: false,
    suspension: null,
    rulesVersion: null,
    petNames: {},
    dayStartHour: null,
    timeZone: null,
    handle: 'user_3f9a0c7b21',
    friends: false,
    demo: null,
  };
});

test('처음에는 이용 규칙을 보여 주고, 동의를 체크해야 「다음」을 누를 수 있다', async () => {
  await renderScreen();
  expect(screen.getAllByRole('header')[0]).toHaveTextContent('닉네임 짓기');
  expect(screen.getByText(RULES.intro)).toBeOnTheScreen();
  for (const { title, items } of RULES.sections) {
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    for (const item of items) expect(screen.getByText(item)).toBeOnTheScreen();
  }
  expect(screen.getByText('언제든 설정에서 바꿀 수 있어요.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '돌아가기' })).toBeNull();
  expect(screen.queryByText(/닉네임을 지웠어요/)).toBeNull();

  await fireEvent.changeText(input(), '별빛');
  expect(button('다음')).toBeDisabled();
  await fireEvent.press(button('다음'));
  expect(mockAgreeToRules).not.toHaveBeenCalled();

  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );
  expect(screen.getByRole('checkbox')).toBeChecked();
  expect(button('다음')).toBeEnabled();
});

test('동의하고 「다음」을 누르면 동의 → 맞춘 닉네임 순서로 저장하고 하루 시각 화면으로 간다', async () => {
  const order: string[] = [];
  mockAgreeToRules.mockImplementation(async () => order.push('agree'));
  mockSaveNickname.mockImplementation(async () => order.push('nickname'));
  await renderScreen();

  await fireEvent.changeText(input(), '  별빛  나비 ');
  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );
  await fireEvent.press(button('다음'));
  expect(order).toEqual(['agree', 'nickname']);
  expect(mockSaveNickname).toHaveBeenCalledWith('별빛 나비');
  expect(mockRouter.replace).toHaveBeenCalledWith('/day-start');
});

test('하루 시각을 이미 고른 회원은 닉네임을 지으면 홈으로 간다', async () => {
  mockMe = { ...mockMe!, dayStartHour: 0, timeZone: 'Asia/Seoul' };
  await renderScreen();

  await fireEvent.changeText(input(), '별빛');
  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );
  await fireEvent.press(button('다음'));
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});

test('이용 규칙의 판이 바뀌어 다시 열리면 지은 닉네임을 채워 두고 다시 동의받는다', async () => {
  mockMe = { ...mockMe!, nickname: '별빛', rulesVersion: '2026-01-01' };
  await renderScreen();
  expect(screen.getAllByRole('header')[0]).toHaveTextContent('바뀐 이용 규칙');
  expect(input()).toHaveDisplayValue('별빛');
  expect(screen.queryByText('언제든 설정에서 바꿀 수 있어요.')).toBeNull();

  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );
  await fireEvent.press(button('다음'));
  expect(mockAgreeToRules).toHaveBeenCalled();
  expect(mockSaveNickname).toHaveBeenCalledWith('별빛');
});

test('관리자가 닉네임을 지웠으면 까닭을 한 줄 알리고, 규칙을 다시 보여 주며 새 닉네임을 받는다', async () => {
  mockMe = {
    ...mockMe!,
    rulesVersion: RULES_VERSION,
    nicknameRemoved: true,
    dayStartHour: 0,
    timeZone: 'Asia/Seoul',
  };
  await renderScreen();
  expect(screen.getAllByRole('header')[0]).toHaveTextContent('닉네임 짓기');
  expect(
    screen.getByText('이용 규칙에 맞지 않아 닉네임을 지웠어요.'),
  ).toBeOnTheScreen();
  expect(screen.getByText(/새 닉네임을 지어 주세요/)).toBeOnTheScreen();
  expect(input()).toHaveDisplayValue('');

  await fireEvent.changeText(input(), '달빛');
  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );
  await fireEvent.press(button('다음'));
  expect(mockSaveNickname).toHaveBeenCalledWith('달빛');
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});

test('빈 닉네임과 규칙에 맞지 않는 닉네임은 보내지 않고 알린다', async () => {
  await renderScreen();
  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );

  await fireEvent.changeText(input(), '   ');
  await fireEvent.press(button('다음'));
  expect(screen.getByRole('alert')).toHaveTextContent('닉네임을 적어 주세요.');

  await fireEvent.changeText(input(), '별빛🌙');
  await fireEvent.press(button('다음'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    /^한글·영문·숫자로 8자까지 지을 수 있어요\./,
  );
  expect(mockAgreeToRules).not.toHaveBeenCalled();
  expect(mockSaveNickname).not.toHaveBeenCalled();
});

test('금칙어라 받지 않으면 어느 말인지 알리지 않고 다시 짓게 한다', async () => {
  mockSaveNickname.mockRejectedValueOnce(new ApiError(400, 'banned-word'));
  await renderScreen();
  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );

  await fireEvent.changeText(input(), '운영자');
  await fireEvent.press(button('다음'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '쓸 수 없는 말이 들어 있어요. 다른 닉네임을 지어 주세요.',
  );
  expect(mockRouter.replace).not.toHaveBeenCalled();

  await fireEvent.changeText(input(), '별빛');
  await fireEvent.press(button('다음'));
  expect(mockSaveNickname).toHaveBeenLastCalledWith('별빛');
  expect(mockRouter.replace).toHaveBeenCalledWith('/day-start');
});

test('앱에 든 이용 규칙이 옛 판이면 앱을 업데이트하라고 알린다', async () => {
  mockAgreeToRules.mockRejectedValue(new ApiError(409, 'rules-outdated'));
  await renderScreen();
  await fireEvent.changeText(input(), '별빛');
  await fireEvent.press(
    screen.getByRole('checkbox', { name: '이용 규칙에 동의해요' }),
  );

  await fireEvent.press(button('다음'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '이용 규칙이 바뀌었어요. 앱을 업데이트한 뒤 다시 해 주세요.',
  );
  expect(mockSaveNickname).not.toHaveBeenCalled();
});

test('설정에서 열면 규칙 없이 지은 닉네임을 채워 두고, 저장하면 닉네임만 보내고 뒤로 간다', async () => {
  mockStatus = 'signed-in';
  mockMe = {
    ...mockMe!,
    nickname: '별빛',
    rulesVersion: '2026-11-18',
    dayStartHour: 0,
  };
  await renderScreen();
  expect(screen.getAllByRole('header')[0]).toHaveTextContent('닉네임');
  expect(screen.queryByText(RULES.intro)).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(input()).toHaveDisplayValue('별빛');

  await fireEvent.changeText(input(), '달빛');
  await fireEvent.press(button('저장하기'));
  expect(mockAgreeToRules).not.toHaveBeenCalled();
  expect(mockSaveNickname).toHaveBeenCalledWith('달빛');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test('설정에서 열었다가 뒤로가기를 누르면 저장하지 않고 뒤로 간다', async () => {
  mockStatus = 'signed-in';
  mockMe = { ...mockMe!, nickname: '별빛', rulesVersion: '2026-11-18' };
  await renderScreen();

  await fireEvent.changeText(input(), '달빛');
  await fireEvent.press(button('돌아가기'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockSaveNickname).not.toHaveBeenCalled();
});
