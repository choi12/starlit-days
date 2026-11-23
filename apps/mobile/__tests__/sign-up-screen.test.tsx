// 가입 화면이 「만 14세 이상」을 체크하기 전에는 가입 버튼을 막는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignUpScreen from '../src/app/sign-up';

const mockCompleteSignup = jest.fn();
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    completeSignup: mockCompleteSignup,
    cancelSignup: jest.fn(),
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));

// 루트 레이아웃처럼 안전 영역 공급자 안에서 연다
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

test('체크하기 전에는 가입하기가 막혀 있고, 체크하면 가입한다', async () => {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SignUpScreen />
    </SafeAreaProvider>,
  );
  const signUp = screen.getByRole('button', { name: '가입하기' });
  expect(signUp).toBeDisabled();

  await fireEvent.press(signUp);
  expect(mockCompleteSignup).not.toHaveBeenCalled();

  await fireEvent.press(
    screen.getByRole('checkbox', { name: '만 14세 이상이에요' }),
  );
  expect(screen.getByRole('checkbox')).toBeChecked();
  expect(signUp).toBeEnabled();

  await fireEvent.press(signUp);
  expect(mockCompleteSignup).toHaveBeenCalledTimes(1);
});
