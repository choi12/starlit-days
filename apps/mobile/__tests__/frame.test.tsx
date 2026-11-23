// 넓은 화면의 앱 틀(iOS·Android 상자, 웹 휴대폰 틀)이 창 폭이 600을 넘나들며 생기거나 없어져도 앱을 다시 마운트하지 않고(쓰던 값이 남는다)
// 그릴 크기만 바꾸는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Dimensions, Pressable } from 'react-native';

import { Frame as NativeFrame, useFrameDimensions } from '../src/ui/frame';
import { Frame as WebFrame } from '../src/ui/frame.web';
import { Text } from '../src/ui/text';
import { SafeArea } from '../test-support/safe-area';

// 누른 횟수를 들고 있다가 그릴 크기와 함께 보인다. 다시 마운트되면 0으로 돌아간다
function Counter() {
  const [count, setCount] = useState(0);
  const { width } = useFrameDimensions();
  return (
    <Pressable accessibilityRole="button" onPress={() => setCount(count + 1)}>
      <Text>{`${count}번 · 폭 ${width}`}</Text>
    </Pressable>
  );
}

async function resize(width: number, height: number) {
  const window = { width, height, scale: 2, fontScale: 1 };
  await act(() => Dimensions.set({ window, screen: window }));
}

afterEach(() => resize(390, 844));

test.each([
  ['iOS·Android', NativeFrame, 480],
  ['웹', WebFrame, 390],
])(
  '%s 틀이 생기거나 없어져도 앱을 다시 마운트하지 않는다',
  async (_, Frame, framedWidth) => {
    await resize(390, 844);
    await render(
      <SafeArea>
        <Frame>
          <Counter />
        </Frame>
      </SafeArea>,
    );
    await fireEvent.press(screen.getByRole('button'));
    expect(screen.getByText('1번 · 폭 390')).toBeOnTheScreen();

    await resize(1024, 1366);
    expect(screen.getByText(`1번 · 폭 ${framedWidth}`)).toBeOnTheScreen();
    await resize(390, 844);
    expect(screen.getByText('1번 · 폭 390')).toBeOnTheScreen();
  },
);
