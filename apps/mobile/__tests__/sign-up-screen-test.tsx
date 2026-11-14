// 가입 화면이 「만 14세 이상」을 체크하기 전에는 가입 버튼을 막는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';

import SignUpScreen from '../src/app/sign-up';

const mockCompleteSignup = jest.fn();
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    completeSignup: mockCompleteSignup,
    cancelSignup: jest.fn(),
  }),
}));
jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));

test('체크하기 전에는 가입하기가 막혀 있고, 체크하면 가입한다', async () => {
  await render(<SignUpScreen />);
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
