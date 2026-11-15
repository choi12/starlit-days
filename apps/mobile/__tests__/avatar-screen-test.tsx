// 꾸미기 화면이 몸에 맞는 머리·옷만 보이고, 고른 모습을 저장한 뒤 처음이면 하루 시각 화면으로, 바꾸기면 뒤로 가는지 확인하는 테스트
import { DEFAULT_AVATARS, withSex } from '@starlit-days/pixel-art';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AvatarScreen from '../src/app/avatar';
import { ApiError, type Me } from '../src/auth/api';
import type { AuthStatus } from '../src/auth/auth-context';

const mockSaveAvatar = jest.fn();
let mockStatus: AuthStatus = 'needs-avatar';
let mockMe: Me | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: mockStatus,
    me: mockMe,
    saveAvatar: mockSaveAvatar,
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), back: jest.fn() },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { replace: jest.Mock; back: jest.Mock };
}>('expo-router');

// 루트 레이아웃처럼 안전 영역 공급자 안에서 연다
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AvatarScreen />
    </SafeAreaProvider>,
  );

const radio = (name: string) => screen.getByRole('radio', { name });
const tab = (name: string) => screen.getByRole('tab', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockSaveAvatar.mockResolvedValue(undefined);
  mockStatus = 'needs-avatar';
  mockMe = {
    id: 7,
    createdAt: '2026-11-15T03:00:00.000Z',
    avatar: null,
    dayStartHour: null,
    timeZone: null,
  };
  // 처음 고를 때 골라 두는 모습을 남자 기본 모습으로 정한다
  jest.spyOn(Math, 'random').mockReturnValue(0);
});

test('처음 고를 때는 몸을 바꾸면 그 몸의 머리만 보이고, 고른 모습을 저장한 뒤 하루 시각 화면으로 간다', async () => {
  await renderScreen();
  expect(screen.getByRole('header')).toHaveTextContent('캐릭터 만들기');
  expect(radio('남자')).toBeChecked();

  await fireEvent.press(radio('여자'));
  await fireEvent.press(tab('머리'));
  expect(tab('머리')).toBeSelected();
  expect(screen.queryByRole('radio', { name: '짧은 앞머리' })).toBeNull();
  await fireEvent.press(radio('포니테일'));
  await fireEvent.press(radio('적갈색'));
  await fireEvent.press(tab('상의'));
  await fireEvent.press(radio('멜빵'));
  await fireEvent.press(tab('신발'));
  await fireEvent.press(radio('슬리퍼'));
  await fireEvent.press(tab('펫'));
  await fireEvent.press(radio('당근이'));
  expect(radio('당근이')).toBeChecked();

  await fireEvent.press(
    screen.getByRole('button', { name: '이대로 시작하기' }),
  );
  expect(mockSaveAvatar).toHaveBeenCalledWith({
    ...withSex(DEFAULT_AVATARS.m, 'f'),
    hair: 'ponytail',
    hairColor: 'ginger',
    top: 'overall',
    shoes: 'slippers',
    pet: 'rabbit',
  });
  expect(mockRouter.replace).toHaveBeenCalledWith('/day-start');
});

test('모습을 바꿀 때는 지금 모습을 골라 둔 채 열고, 저장하거나 취소하면 뒤로 간다', async () => {
  mockStatus = 'signed-in';
  mockMe = { ...mockMe!, avatar: DEFAULT_AVATARS.f };
  await renderScreen();
  expect(screen.getByRole('header')).toHaveTextContent('캐릭터 꾸미기');
  expect(radio('여자')).toBeChecked();
  await fireEvent.press(tab('상의'));
  expect(radio('니트')).toBeChecked();
  expect(radio('노랑')).toBeChecked();

  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockSaveAvatar).not.toHaveBeenCalled();

  await fireEvent.press(radio('하늘색'));
  await fireEvent.press(screen.getByRole('button', { name: '저장하기' }));
  expect(mockSaveAvatar).toHaveBeenCalledWith({
    ...DEFAULT_AVATARS.f,
    topColor: 'sky',
  });
  expect(mockRouter.back).toHaveBeenCalledTimes(2);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test('저장이 실패하면 문구를 보이고 그 화면에 남는다', async () => {
  mockSaveAvatar.mockRejectedValue(new ApiError(500, undefined));
  await renderScreen();
  const save = screen.getByRole('button', { name: '이대로 시작하기' });
  await fireEvent.press(save);
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(save).toBeEnabled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});
