// 공용 글자 컴포넌트가 iOS 한글 낱말 단위 줄바꿈을 켜고 받은 스타일을 그대로 넘기며, 글자·입력 칸 모두 기기 글자 크기 설정을 따르지 않는지 확인하는 테스트
import { render, screen } from '@testing-library/react-native';

import { Text, TextInput } from '../src/ui/text';

test('iOS에서 한글을 낱말 단위로 줄바꿈하고 받은 스타일을 넘긴다', async () => {
  await render(<Text style={{ color: '#ffd27a' }}>구글 계정의 이름</Text>);
  const text = screen.getByText('구글 계정의 이름');
  expect(text).toHaveProp('lineBreakStrategyIOS', 'hangul-word');
  expect(text).toHaveStyle({ color: '#ffd27a' });
});

test('글자와 입력 칸은 기기 글자 크기 설정으로 커지지 않는다', async () => {
  await render(
    <>
      <Text>보유 별</Text>
      <TextInput placeholder="닉네임" />
    </>,
  );
  expect(screen.getByText('보유 별')).toHaveProp('allowFontScaling', false);
  expect(screen.getByPlaceholderText('닉네임')).toHaveProp(
    'allowFontScaling',
    false,
  );
});
