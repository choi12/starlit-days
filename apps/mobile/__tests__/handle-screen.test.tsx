// 핸들 화면이 지금 핸들을 채워 보이고, 맞춘 핸들을 저장해 뒤로 가며, 규칙에 맞지 않거나 서버가 받지 않으면 알리는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import HandleScreen from '../src/app/handle';
import { ApiError } from '../src/auth/api';
import { colors } from '../src/ui/styles';
import { SafeArea } from '../test-support/safe-area';

const mockSaveHandle = jest.fn();
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    me: { handle: 'user_3f9a0c7b21' },
    saveHandle: mockSaveHandle,
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
  },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock };
}>('expo-router');

const button = (name: string) => screen.getByRole('button', { name });
const input = () => screen.getByLabelText('핸들');
const RULE =
  '영문·숫자·밑줄(_)로 4~15자까지 지을 수 있어요. 바꾸면 예전 핸들은 다른 이웃이 쓸 수 있어요.';

async function save(text: string) {
  await fireEvent.changeText(input(), text);
  await act(() => fireEvent.press(button('저장하기')));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSaveHandle.mockResolvedValue(undefined);
});

test('지금 핸들을 채워 보이고, 앞의 @를 떼고 소문자로 맞춰 저장한 뒤 뒤로 간다', async () => {
  await render(
    <SafeArea>
      <HandleScreen />
    </SafeArea>,
  );
  expect(screen.getByRole('header')).toHaveTextContent('핸들');
  expect(input()).toHaveDisplayValue('user_3f9a0c7b21');

  await save(' @Moon_Light7 ');
  expect(mockSaveHandle).toHaveBeenCalledWith('moon_light7');
  expect(mockRouter.back).toHaveBeenCalled();
});

test('규칙에 맞지 않으면 안내를 오류로 바꾸고 저장하지 않는다', async () => {
  await render(
    <SafeArea>
      <HandleScreen />
    </SafeArea>,
  );
  expect(screen.getByText(RULE)).not.toHaveStyle({ color: colors.danger });

  for (const text of ['abc', 'moon.light', '별빛별빛']) {
    await save(text);
    expect(screen.getByRole('alert')).toHaveTextContent(RULE);
  }
  expect(mockSaveHandle).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('지금 핸들 그대로면 저장하지 않고 뒤로 간다', async () => {
  await render(
    <SafeArea>
      <HandleScreen />
    </SafeArea>,
  );
  await act(() => fireEvent.press(button('저장하기')));
  expect(mockSaveHandle).not.toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalled();
});

test('다른 이웃이 쓰는 핸들이나 금칙어는 알리고 화면에 남는다', async () => {
  await render(
    <SafeArea>
      <HandleScreen />
    </SafeArea>,
  );
  mockSaveHandle.mockRejectedValueOnce(new ApiError(409, 'handle-taken'));
  await save('moonlight');
  expect(screen.getByRole('alert')).toHaveTextContent(
    '다른 이웃이 쓰고 있는 핸들이에요. 다른 핸들을 지어 주세요.',
  );

  mockSaveHandle.mockRejectedValueOnce(new ApiError(400, 'banned-word'));
  await save('star_lit');
  expect(screen.getByRole('alert')).toHaveTextContent(
    '쓸 수 없는 말이 들어 있어요. 다른 핸들을 지어 주세요.',
  );
  expect(mockRouter.back).not.toHaveBeenCalled();
  expect(button('저장하기')).toBeEnabled();
});

test('체험 회원이 깊은 주소로 열어 저장하면 체험판이라 바꿀 수 없다고 알린다', async () => {
  await render(
    <SafeArea>
      <HandleScreen />
    </SafeArea>,
  );
  mockSaveHandle.mockRejectedValueOnce(new ApiError(403, 'demo'));
  await save('moonlight');
  expect(screen.getByRole('alert')).toHaveTextContent(
    '체험판에서는 핸들을 바꿀 수 없어요.',
  );
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('뒤로가기를 누르면 저장하지 않고 뒤로 간다', async () => {
  await render(
    <SafeArea>
      <HandleScreen />
    </SafeArea>,
  );
  await fireEvent.press(button('돌아가기'));
  expect(mockSaveHandle).not.toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalled();
});
