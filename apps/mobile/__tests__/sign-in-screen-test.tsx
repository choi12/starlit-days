// 로그인 화면이 로고를 제목으로 알리고, 구글 버튼으로 로그인하며, 실패하면 안내하고, 웹 체험판 빌드에서는 「체험해 보기」로 들어가는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignInScreen from '../src/app/sign-in';
import { ApiError } from '../src/auth/api';

const mockSignIn = jest.fn();
const mockStartDemo = jest.fn();
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    startDemo: mockStartDemo,
    notice: null,
  }),
}));
// 구글 로그인이 되는 기기(iOS·Android)인지와 웹 체험판 빌드인지는 테스트가 정한다
let mockGoogle = true;
jest.mock('../src/auth/google', () => ({
  get googleSignInAvailable() {
    return mockGoogle;
  },
  googleErrorMessage: () => null,
}));
// 가짜 모듈의 getter는 처음 한 번만 읽혀서, 체험판 빌드 여부는 가짜 모듈의 값을 바꿔 정한다
jest.mock('../src/config', () => ({
  ...jest.requireActual('../src/config'),
  DEMO_ENABLED: false,
}));
const config = jest.requireMock<{ DEMO_ENABLED: boolean }>('../src/config');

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

beforeEach(() => {
  jest.clearAllMocks();
  mockGoogle = true;
  config.DEMO_ENABLED = false;
});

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

test('앱에는 「체험해 보기」가 없다', async () => {
  await renderScreen();
  expect(screen.queryByRole('button', { name: '체험해 보기' })).toBeNull();
});

test('웹 체험판 빌드면 구글 버튼 대신 「체험해 보기」와 체험판 안내를 보이고, 누르면 체험 계정으로 들어간다', async () => {
  mockGoogle = false;
  config.DEMO_ENABLED = true;
  mockStartDemo.mockResolvedValue(undefined);
  await renderScreen();
  expect(
    screen.queryByRole('button', { name: 'Google로 계속하기' }),
  ).toBeNull();
  expect(screen.queryByText(/웹에서는 아직 로그인할 수 없어요/)).toBeNull();
  expect(
    screen.getByText(
      '구글 로그인 없이 둘러보는 체험판이에요. 이웃은 시연용으로 만든 회원이고, 만든 마을은 7일 뒤 지워져요.',
    ),
  ).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '체험해 보기' }));
  expect(mockStartDemo).toHaveBeenCalledTimes(1);
  expect(mockSignIn).not.toHaveBeenCalled();
});

test('체험 마을이 오늘 한도에 찼거나 같은 곳에서 여러 번 만들었으면 그에 맞게 안내한다', async () => {
  mockGoogle = false;
  config.DEMO_ENABLED = true;
  await renderScreen();
  const button = screen.getByRole('button', { name: '체험해 보기' });

  mockStartDemo.mockRejectedValueOnce(new ApiError(429, 'demo-busy'));
  await fireEvent.press(button);
  expect(screen.getByRole('alert')).toHaveTextContent(
    '오늘은 체험해 보는 사람이 많아요. 내일 다시 와 주세요.',
  );

  mockStartDemo.mockRejectedValueOnce(new ApiError(429, undefined));
  await fireEvent.press(button);
  expect(screen.getByRole('alert')).toHaveTextContent(
    '체험 마을을 여러 번 만들었어요. 1시간 뒤 다시 해 주세요.',
  );
  expect(button).toBeEnabled();
});

test('체험판이 아닌 웹 빌드는 앱에서 로그인하라고만 안내한다', async () => {
  mockGoogle = false;
  await renderScreen();
  expect(
    screen.getByText(/웹에서는 아직 로그인할 수 없어요/),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button')).toBeNull();
});
