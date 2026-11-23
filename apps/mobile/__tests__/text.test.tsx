// 공용 글자 컴포넌트가 iOS 한글 낱말 단위 줄바꿈을 켜고 받은 스타일을 그대로 넘기는지 확인하는 테스트
import { render, screen } from '@testing-library/react-native';

import { Text } from '../src/ui/text';

test('iOS에서 한글을 낱말 단위로 줄바꿈하고 받은 스타일을 넘긴다', async () => {
  await render(<Text style={{ color: '#ffd27a' }}>구글 계정의 이름</Text>);
  const text = screen.getByText('구글 계정의 이름');
  expect(text).toHaveProp('lineBreakStrategyIOS', 'hangul-word');
  expect(text).toHaveStyle({ color: '#ffd27a' });
});
