// 방 장면에서 펫 위에 뜨는 말풍선. 사람을 가리지 않게 펫에서 사람 반대쪽으로 펼치고 꼬리로 펫을 가리킨다(이웃 방도 같이 쓴다)
import { PixelRatio, StyleSheet, type ViewStyle } from 'react-native';
import { SpeechBubble, TAIL_INSET, TAIL_OUT } from '../pet/speech-bubble';

// 말풍선이 화면 가장자리와 띄우는 거리(dp)와 가장 넓은 폭(dp)
const BUBBLE_MARGIN = 8;
const BUBBLE_MAX_W = 240;

// 펫 위의 말풍선. 사람을 가리지 않게 펫에서 사람 반대쪽(side)으로 펼치고, 꼬리는 펫 쪽 끝에서 펫을 가리킨다.
// 처음에는 숨긴 채 크기를 재고, 잰 뒤 꼬리 끝이 (pointX, anchorY)에 오게 놓는다. 폭이 모자라면 말이 두 줄이 된다
export function PetBubble({
  name,
  text,
  cell,
  left,
  sceneW,
  side,
  anchorY,
  pointX,
  size,
  onSize,
  onPress,
  testID,
}: {
  name: string;
  text: string;
  cell: number;
  left: number;
  sceneW: number;
  // 펼치는 쪽(-1 왼쪽, 그 밖에는 오른쪽)
  side: number;
  anchorY: number;
  pointX: number;
  size: { w: number; h: number } | null;
  onSize: (w: number, h: number) => void;
  // 이름을 묻는 말풍선이면 누를 수 있다
  onPress?: () => void;
  testID?: string;
}) {
  const inset = TAIL_INSET * cell;
  // 펫 쪽 끝에서 펼치는 쪽 화면 가장자리까지가 쓸 수 있는 폭이다
  const room =
    side < 0
      ? pointX + inset - BUBBLE_MARGIN
      : sceneW - BUBBLE_MARGIN - (pointX - inset);
  const maxWidth = Math.min(BUBBLE_MAX_W, room);
  // 말풍선은 누르기를 아래 펫으로 넘기고, 이름을 묻는 말풍선만 누를 수 있다
  const bubble: ViewStyle = onPress
    ? { ...local.bubble, pointerEvents: 'auto' }
    : local.bubble;
  let style: ViewStyle = { ...bubble, maxWidth, opacity: 0 };
  let tailAt = 0;
  if (size) {
    const free = side < 0 ? pointX + inset - size.w : pointX - inset;
    // 테두리가 방 그림의 칸 줄에 맞게 왼쪽 끝을 칸 단위로 맞춘다
    const x = left + Math.round((free - left) / cell) * cell;
    style = {
      ...bubble,
      maxWidth,
      left: x,
      top: PixelRatio.roundToNearestPixel(anchorY - TAIL_OUT * cell - size.h),
    };
    tailAt = Math.min(Math.max(pointX - x, inset), size.w - inset);
  }
  return (
    <SpeechBubble
      name={name}
      text={text}
      unit={cell}
      tail="down"
      tailAt={tailAt}
      style={style}
      onLayout={({ nativeEvent: { layout } }) =>
        onSize(layout.width, layout.height)
      }
      onPress={onPress}
      accessibilityHint={onPress && '이름 짓기 창을 열어요'}
      actionLabel={onPress && '변경하기'}
      testID={testID}
    />
  );
}

const local = StyleSheet.create({
  bubble: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
});
