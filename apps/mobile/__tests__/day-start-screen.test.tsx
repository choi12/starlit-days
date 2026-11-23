// 하루가 바뀌는 시각 화면이 처음에는 자정을 골라 두고, 고른 시각을 저장한 뒤 처음이면 홈으로, 설정에서 왔으면 뒤로 가는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { Me } from '@starlit-days/shared';

import { SafeArea } from '../test-support/safe-area';
import DayStartScreen from '../src/app/day-start';
import { ApiError } from '../src/auth/api';
import type { AuthStatus } from '../src/auth/auth-context';

const mockSaveDaySettings = jest.fn();
let mockStatus: AuthStatus = 'needs-day-start';
let mockMe: Me | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: mockStatus,
    me: mockMe,
    saveDaySettings: mockSaveDaySettings,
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

const radio = (name: string) => screen.getByRole('radio', { name });
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockSaveDaySettings.mockResolvedValue(undefined);
  mockStatus = 'needs-day-start';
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

test('처음 고를 때는 자정을 골라 두고, 고른 시각을 저장한 뒤 홈으로 간다', async () => {
  await render(
    <SafeArea>
      <DayStartScreen />
    </SafeArea>,
  );
  expect(screen.getByRole('header')).toHaveTextContent('하루가 바뀌는 시각');
  expect(screen.getByText('언제든 설정에서 바꿀 수 있어요.')).toBeOnTheScreen();
  expect(screen.getAllByRole('radio')).toHaveLength(7);
  expect(radio('자정')).toBeChecked();
  expect(screen.queryByRole('button', { name: '돌아가기' })).toBeNull();

  await fireEvent.press(radio('새벽 4시'));
  expect(radio('새벽 4시')).toBeChecked();
  expect(radio('자정')).not.toBeChecked();

  await fireEvent.press(button('시작하기'));
  expect(mockSaveDaySettings).toHaveBeenCalledWith(4);
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});

test('설정에서 열면 저장한 시각을 골라 두고, 저장하면 뒤로 간다', async () => {
  mockStatus = 'signed-in';
  mockMe = { ...mockMe!, dayStartHour: 3, timeZone: 'Asia/Seoul' };
  await render(
    <SafeArea>
      <DayStartScreen />
    </SafeArea>,
  );
  expect(radio('새벽 3시')).toBeChecked();
  expect(screen.queryByText('언제든 설정에서 바꿀 수 있어요.')).toBeNull();

  await fireEvent.press(radio('새벽 6시'));
  await fireEvent.press(button('저장하기'));
  expect(mockSaveDaySettings).toHaveBeenCalledWith(6);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test('설정에서 열었다가 뒤로가기를 누르면 저장하지 않고 뒤로 간다', async () => {
  mockStatus = 'signed-in';
  mockMe = { ...mockMe!, dayStartHour: 3, timeZone: 'Asia/Seoul' };
  await render(
    <SafeArea>
      <DayStartScreen />
    </SafeArea>,
  );

  await fireEvent.press(radio('새벽 6시'));
  await fireEvent.press(button('돌아가기'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockSaveDaySettings).not.toHaveBeenCalled();
});

test('저장하지 못하면 문구를 보이고 그 화면에 남는다', async () => {
  mockSaveDaySettings.mockRejectedValue(new ApiError(500, undefined));
  await render(
    <SafeArea>
      <DayStartScreen />
    </SafeArea>,
  );

  await fireEvent.press(button('시작하기'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(button('시작하기')).toBeEnabled();
});
