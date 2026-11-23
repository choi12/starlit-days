// 이용 규칙 화면이 규칙 본문·연락처·판을 보이고 돌아가기로 앞 화면으로 가는지 확인하는 테스트
import { RULES, RULES_VERSION } from '@starlit-days/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';

import RulesScreen from '../src/app/rules';
import { SafeArea } from '../test-support/safe-area';

jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
  },
}));
const { router: mockRouter } = jest.requireMock<{
  router: { back: jest.Mock };
}>('expo-router');

test('규칙 본문, 연락처와 판을 보이고, 돌아가기로 앞 화면으로 간다', async () => {
  await render(
    <SafeArea>
      <RulesScreen />
    </SafeArea>,
  );
  expect(screen.getAllByRole('header')[0]).toHaveTextContent('이용 규칙');
  expect(screen.getByText(RULES.intro)).toBeOnTheScreen();
  for (const { title, items } of RULES.sections) {
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    for (const item of items) expect(screen.getByText(item)).toBeOnTheScreen();
  }
  expect(
    screen.getByText(/메일\(hello@starlitdays\.com\)로 알려 주세요/),
  ).toBeOnTheScreen();
  expect(screen.getByText(`${RULES_VERSION} 판`)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(mockRouter.back).toHaveBeenCalled();
});
