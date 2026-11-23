// 창밖 별 위에서 잠깐 켜졌다 꺼지는 네 갈래 반짝임(내 방·이웃 방·건물이 같이 쓴다)
import { twinkle } from '@starlit-days/pixel-art';
import { useMemo } from 'react';
import { View, type ViewStyle } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { useCycle } from './frames';

// 창밖 별은 1.5초마다 하나씩 차례로 반짝인다. 도트 그림처럼 밝기를 0.5 → 1 → 0.5로 끊어 바꿔서
// 반짝임 한 번에 화면을 네 번만 다시 그린다(투명도를 매 프레임 바꾸면 Android에서 큰 배경 위 합성이 버벅였다)
export const TWINKLE_GAP = 1500;
const TWINKLE_STEP = 120;
const TWINKLE = twinkle();

// 창밖 별 위에 네 갈래 반짝임을 잠깐 켰다 끈다. first(ms) 뒤 처음 반짝이고 period(ms)마다 다시 반짝인다
export function Twinkle({
  testID,
  style,
  cell,
  first,
  period,
}: {
  testID: string;
  style: ViewStyle;
  cell: number;
  first: number;
  period: number;
}) {
  const steps = useMemo(
    () =>
      [
        [period - 4 * TWINKLE_STEP, 0],
        [TWINKLE_STEP, 0.5],
        [2 * TWINKLE_STEP, 1],
        [TWINKLE_STEP, 0.5],
      ] as const,
    [period],
  );
  const opacity = useCycle(true, steps, first);
  return (
    <View testID={testID} style={[style, { opacity }]}>
      <PixelArt grid={TWINKLE} cell={cell} />
    </View>
  );
}
