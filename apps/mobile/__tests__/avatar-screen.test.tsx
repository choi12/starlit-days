// 꾸미기 화면이 몸에 맞는 머리·옷만 보이고, 고른 모습을 저장한 뒤 처음이면 닉네임 화면으로, 바꾸기면 뒤로 가고,
// 바꿀 때는 「펫」 탭의 「이름 바꾸기」 창에서 펫마다 이름을 바꿔 저장하는지 확인하는 테스트
import {
  DEFAULT_AVATARS,
  randomAvatar,
  withSex,
  type Avatar,
  type PetKind,
} from '@starlit-days/pixel-art';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Me } from '@starlit-days/shared';

import AvatarScreen from '../src/app/avatar';
import { ApiError } from '../src/auth/api';
import type { AuthStatus } from '../src/auth/auth-context';

// 저장해 둔 여자 모습(처음 기본값과 다른 모습)
const SAVED_F: Avatar = {
  sex: 'f',
  skin: 'tone3',
  hair: 'long',
  hairColor: 'brown',
  top: 'knit',
  topColor: 'yellow',
  bottom: 'skirt',
  bottomColor: 'purple',
  shoes: 'sneakers',
  shoesColor: 'mauve',
  pet: 'dog',
};

const mockSaveAvatar = jest.fn();
const mockSavePetName = jest.fn();
let mockStatus: AuthStatus = 'needs-avatar';
let mockMe: Me | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    status: mockStatus,
    me: mockMe,
    saveAvatar: mockSaveAvatar,
    savePetName: mockSavePetName,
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
  // 실제 Context처럼 저장한 펫 이름을 내 정보에 바로 담는다
  mockSavePetName.mockImplementation(
    async (pet: PetKind, name: string | null) => {
      mockMe = { ...mockMe!, petNames: { ...mockMe!.petNames, [pet]: name } };
    },
  );
  mockStatus = 'needs-avatar';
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
  // 처음 고를 때 골라 두는 모습을 남자 기본 모습으로 정한다
  jest.spyOn(Math, 'random').mockReturnValue(0);
});

test('처음에는 프리셋 가운데 하나로 열고, 「랜덤」은 몸은 두고 나머지를 부위마다 무작위로 고른다', async () => {
  await renderScreen();
  // 무작위 수 0은 남자 첫 프리셋(남자 기본 모습)이다
  expect(radio('남자')).toBeChecked();
  jest.spyOn(Math, 'random').mockReturnValue(0.99);
  await fireEvent.press(
    screen.getByRole('button', { name: '무작위로 꾸미기' }),
  );
  expect(radio('남자')).toBeChecked();
  await fireEvent.press(
    screen.getByRole('button', { name: '이대로 시작하기' }),
  );
  expect(mockSaveAvatar).toHaveBeenCalledWith(randomAvatar('m', () => 0.99));
});

test('처음 고를 때는 몸을 바꾸면 그 몸의 머리만 보이고, 고른 모습을 저장한 뒤 닉네임 화면으로 간다', async () => {
  await renderScreen();
  expect(screen.getByRole('header')).toHaveTextContent('캐릭터 만들기');
  expect(screen.getByText('언제든 설정에서 바꿀 수 있어요.')).toBeOnTheScreen();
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
  // 처음 만들 때는 이름을 바꾸지 않는다(「내 방」에서 펫이 묻는다)
  expect(screen.queryByRole('button', { name: '이름 바꾸기' })).toBeNull();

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
  expect(mockRouter.replace).toHaveBeenCalledWith('/nickname');
});

test('모습을 바꿀 때는 지금 모습을 골라 둔 채 열고, 저장하거나 뒤로가기를 누르면 뒤로 간다', async () => {
  mockStatus = 'signed-in';
  mockMe = { ...mockMe!, avatar: SAVED_F };
  await renderScreen();
  expect(screen.getByRole('header')).toHaveTextContent('캐릭터 꾸미기');
  expect(screen.queryByText('언제든 설정에서 바꿀 수 있어요.')).toBeNull();
  expect(radio('여자')).toBeChecked();
  await fireEvent.press(tab('상의'));
  expect(radio('니트')).toBeChecked();
  expect(radio('노랑')).toBeChecked();

  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockSaveAvatar).not.toHaveBeenCalled();

  await fireEvent.press(radio('하늘색'));
  await fireEvent.press(screen.getByRole('button', { name: '저장하기' }));
  expect(mockSaveAvatar).toHaveBeenCalledWith({
    ...SAVED_F,
    topColor: 'sky',
  });
  expect(mockRouter.back).toHaveBeenCalledTimes(2);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test('바꿀 때는 고르기 칸에 펫마다 이름을 보이고, 「이름 바꾸기」 창에서 고른 펫의 이름을 바로 저장한다', async () => {
  mockStatus = 'signed-in';
  mockMe = {
    ...mockMe!,
    avatar: SAVED_F,
    petNames: { cat: '나비', dog: null },
  };
  await renderScreen();
  await fireEvent.press(tab('펫'));
  expect(radio('나비')).toBeOnTheScreen();
  expect(radio('콩이')).toBeChecked();
  const rename = () =>
    act(() =>
      fireEvent.press(screen.getByRole('button', { name: '이름 바꾸기' })),
    );
  const input = () => screen.queryByLabelText('펫 이름');

  // 지은 이름이 없으면 빈 칸으로 열고, 새 이름을 바로 저장한다
  await rename();
  expect(
    screen.getByRole('header', { name: '콩이의 새 이름' }),
  ).toBeOnTheScreen();
  expect(input()).toHaveDisplayValue('');
  await fireEvent.changeText(input()!, ' 콩떡 ');
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '이 이름으로 부를게' })),
  );
  expect(mockSavePetName).toHaveBeenLastCalledWith('dog', '콩떡');
  expect(input()).toBeNull();
  expect(radio('콩떡')).toBeChecked();

  // 다른 펫을 고르면 그 펫의 이름을 바꾸고, 지은 이름으로 채워 연다. 「기본 이름으로」는 기본 이름으로 돌린다
  await fireEvent.press(radio('나비'));
  await rename();
  expect(input()).toHaveDisplayValue('나비');
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '기본 이름으로' })),
  );
  expect(mockSavePetName).toHaveBeenLastCalledWith('cat', null);
  expect(radio('치즈')).toBeChecked();

  // 이름은 창에서 저장했고, 꾸미기 저장은 모습만 보낸다
  await fireEvent.press(screen.getByRole('button', { name: '저장하기' }));
  expect(mockSaveAvatar).toHaveBeenCalledWith({
    ...SAVED_F,
    pet: 'cat',
  });
  expect(mockSavePetName).toHaveBeenCalledTimes(2);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

test('이름을 저장하지 못하면 창에 알리고, 규칙에 맞지 않는 이름은 보내지 않는다', async () => {
  mockStatus = 'signed-in';
  mockMe = { ...mockMe!, avatar: SAVED_F };
  mockSavePetName.mockRejectedValueOnce(new ApiError(500, undefined));
  await renderScreen();
  await fireEvent.press(tab('펫'));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '이름 바꾸기' })),
  );
  const save = () =>
    act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: '이 이름으로 부를게' }),
      ),
    );
  await fireEvent.changeText(screen.getByLabelText('펫 이름'), '콩떡!');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent(
    '한글·영문·숫자로 8자까지 지을 수 있어요.',
  );
  expect(mockSavePetName).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText('펫 이름'), '콩떡');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent(
    '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.',
  );
  expect(screen.getByLabelText('펫 이름')).toBeOnTheScreen();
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
