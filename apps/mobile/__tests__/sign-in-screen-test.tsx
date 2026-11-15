// 로그인 화면이 로고를 제목으로 알리고, 구글 버튼으로 로그인하며, 실패하면 안내하는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignInScreen from '../src/app/sign-in';

const mockSignIn = jest.fn();
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({ signIn: mockSignIn, notice: null }),
}));
jest.mock('../src/auth/google', () => ({
  googleSignInAvailable: true,
  googleErrorMessage: () => null,
}));

// 루트 레이아웃처럼 안전 영역 공급자 안에서 연다
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SignInScreen />
    </SafeAreaProvider>,
  );

beforeEach(() => jest.clearAllMocks());

test('도트 로고를 앱 이름 제목으로 알리고 구글 버튼으로 로그인한다', async () => {
  mockSignIn.mockResolvedValue(undefined);
  await renderScreen();
  expect(screen.getByRole('header', { name: 'Starlit Days' })).toBeTruthy();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Google로 계속하기' }),
  );
  expect(mockSignIn).toHaveBeenCalledTimes(1);
});

test('로그인에 실패하면 안내를 보이고 버튼을 다시 누를 수 있다', async () => {
  mockSignIn.mockRejectedValue(new Error('network'));
  await renderScreen();
  const button = screen.getByRole('button', { name: 'Google로 계속하기' });

  await fireEvent.press(button);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(button).toBeEnabled();
});
