// 방 장면의 움직임 바탕. 정해진 시간표대로 값을 돌리는 useCycle과, 같은 크기의 그림 여러 장을 겹쳐 두고 한 장만 보이는 Frames.
// 장면은 투명도를 매 프레임 바꾸지 않고 겹친 장을 0/1로 바꿔 움직인다(Android에서 큰 배경 위 합성이 버벅였다)
import type { Grid, Point } from '@starlit-days/pixel-art';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { PixelArt } from '../ui/pixel-art';

// 장면의 칸 좌표를 화면 자리(절대 위치)로 바꾸는 함수
export type Place = (p: Point) => ViewStyle;

// steps의 [머무는 시간(ms), 값]을 차례로 돌며 지금 값을 준다. 첫 값은 first(ms) 동안 머문다.
// animate가 false면 첫 값에 머문다
export function useCycle<T>(
  animate: boolean,
  steps: readonly (readonly [number, T])[],
  first = steps[0][0],
): T {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!animate) return;
    let i = 0;
    let timer = setTimeout(function next() {
      i = (i + 1) % steps.length;
      setIndex(i);
      timer = setTimeout(next, steps[i][0]);
    }, first);
    return () => clearTimeout(timer);
  }, [animate, steps, first]);
  return steps[index][1];
}

// 같은 크기의 그림 여러 장을 겹쳐 두고 shown번째만 보인다. 장을 바꿀 때 그림을 다시 만들지 않는다
export function Frames({
  frames,
  shown,
  cell,
  style,
  testID,
}: {
  frames: readonly Grid[];
  shown: number;
  cell: number;
  style?: ViewStyle;
  testID: string;
}) {
  return (
    <View testID={testID} style={style}>
      {frames.map((grid, n) => (
        <View
          key={n}
          style={[n > 0 && local.stacked, n !== shown && local.hidden]}
        >
          <PixelArt grid={grid} cell={cell} />
        </View>
      ))}
    </View>
  );
}

const local = StyleSheet.create({
  stacked: { position: 'absolute', left: 0, top: 0 },
  hidden: { opacity: 0 },
});
