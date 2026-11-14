// 첫 화면이 앱 이름을 보여 주는지 확인하는 테스트
import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../src/app/index';

test('앱 이름을 보여 준다', async () => {
  await render(<HomeScreen />);

  expect(screen.getByText('Starlit Days')).toBeOnTheScreen();
});
