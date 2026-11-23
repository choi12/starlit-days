// 처음 가입한 회원에게 튜토리얼을 띄워 단계마다 그 탭으로 옮기고, 안내하는 동안 탭 화면을 화면 읽기 프로그램에서 감추고 단계를 읽어 주며,
// 끝내거나 건너뛰면 회원마다 기억해 다시 띄우지 않는지 확인하는 테스트
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { TUTORIAL, TutorialOverlay } from '../src/tutorial/tutorial';
import { TutorialTargetsProvider } from '../src/tutorial/tutorial-targets';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
const { router: mockRouter } = jest.requireMock<{
  router: { navigate: jest.Mock };
}>('expo-router');
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({ me: { id: 7 } }),
}));

// 잴 틀은 테스트에서 그리지 않는다(자리는 기기·웹에서 본다)
const tutorial = () => (
  <TutorialTargetsProvider>
    <TutorialOverlay frame={{ current: null }}>
      <Text testID="tabs">탭 화면</Text>
    </TutorialOverlay>
  </TutorialTargetsProvider>
);
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

test('처음이면 첫 단계부터 띄우고, 「다음」마다 그 단계의 탭으로 옮기며, 마지막 「시작하기」로 끝내고 기억한다', async () => {
  await render(tutorial());
  expect(await screen.findByText('1 / 6')).toBeOnTheScreen();
  expect(screen.getByRole('header')).toHaveTextContent(TUTORIAL[0].title);
  expect(mockRouter.navigate).toHaveBeenLastCalledWith('/');

  for (let n = 1; n < TUTORIAL.length; n++) {
    await act(() => fireEvent.press(button('다음')));
    expect(screen.getByText(`${n + 1} / 6`)).toBeOnTheScreen();
    expect(screen.getByRole('header')).toHaveTextContent(TUTORIAL[n].title);
    if (TUTORIAL[n].route !== TUTORIAL[n - 1].route)
      expect(mockRouter.navigate).toHaveBeenLastCalledWith(TUTORIAL[n].route);
  }
  // 마지막 단계에는 건너뛰기가 없다
  expect(screen.queryByRole('button', { name: '건너뛰기' })).toBeNull();
  await act(() => fireEvent.press(button('시작하기')));
  expect(screen.queryByTestId('tutorial')).toBeNull();
  expect(await AsyncStorage.getItem('tutorial-done:7')).toBe('1');
});

test('안내하는 동안 탭 화면을 화면 읽기 프로그램에서 감추고, 단계마다 읽어 주며, 끝내면 다시 보인다', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await render(tutorial());
  await screen.findByText('1 / 6');
  // 감춘 요소는 기본 찾기에서 빠진다
  expect(screen.queryByTestId('tabs')).toBeNull();
  expect(
    screen.getByTestId('tabs', { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(screen.getByTestId('tutorial')).toHaveProp('aria-modal', true);
  expect(announce).toHaveBeenLastCalledWith(
    `${TUTORIAL[0].title}. 별은 보유 별, 유리병은 별빛 유리병에 모인 별이에요. 할 일을 그날 끝낼 때마다 둘 다 하나씩 늘고, 아이템을 사면 보유 별만 줄어요.`,
  );
  await act(() => fireEvent.press(button('다음')));
  expect(announce).toHaveBeenLastCalledWith(
    expect.stringMatching(new RegExp(`^${TUTORIAL[1].title}\\. `)),
  );

  await act(() => fireEvent.press(button('건너뛰기')));
  expect(screen.getByTestId('tabs')).toBeOnTheScreen();
});

test('「건너뛰기」로 바로 끝내고, 본 회원에게는 다시 띄우지 않는다', async () => {
  await render(tutorial());
  await screen.findByText('1 / 6');
  await act(() => fireEvent.press(button('건너뛰기')));
  expect(screen.queryByTestId('tutorial')).toBeNull();
  await screen.unmount();

  await render(tutorial());
  // 저장소를 읽을 시간을 준다
  await act(async () => {});
  expect(screen.queryByTestId('tutorial')).toBeNull();
});

test('글 속 별·유리병 그림은 화면 읽기 프로그램에 그 이름으로 읽힌다', async () => {
  await render(tutorial());
  await screen.findByText('1 / 6');
  expect(
    screen.getByLabelText(
      '별은 보유 별, 유리병은 별빛 유리병에 모인 별이에요. 할 일을 그날 끝낼 때마다 둘 다 하나씩 늘고, 아이템을 사면 보유 별만 줄어요.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/\[별\]|\[병\]/)).toBeNull();
});

test('굵게 적은 말은 굵은 글자로 보인다', async () => {
  await render(tutorial());
  await screen.findByText('1 / 6');
  expect(screen.getByText('할 일을 그날 끝낼 때마다')).toHaveStyle({
    fontWeight: '700',
  });
});
