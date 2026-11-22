// 다른 회원의 메뉴를 여는 「⋯」 버튼. 글꼴마다 모양이 다른 글자 대신 네모 점 셋을 그린다
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { colors } from '../ui/styles';

type Props = {
  // 화면 읽기 프로그램이 읽는 이름(「별빛 메뉴」)
  label: string;
  onPress: () => void;
  color?: string;
  // 버튼 밖으로 넓힌 누르는 자리. 옆에 다른 버튼이 붙어 있으면 줄인다
  hitSlop?: number;
  // 점 한 변의 길이(dp). 점 사이는 그보다 1 작다
  dot?: number;
  // 자리와 바탕. 점의 배치는 이 버튼이 정한다
  style?: StyleProp<ViewStyle>;
  // 누르는 동안 더할 모양(장면 위 알약이면 짙어지고 작아진다)
  pressedStyle?: StyleProp<ViewStyle>;
};

export function MoreButton({
  label,
  onPress,
  color = colors.muted,
  hitSlop = 10,
  dot = 4,
  style,
  pressedStyle,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={hitSlop}
      style={({ pressed }) => [
        style,
        local.button,
        { gap: dot - 1 },
        pressed && pressedStyle,
      ]}
    >
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{ width: dot, height: dot, backgroundColor: color }}
        />
      ))}
    </Pressable>
  );
}

const local = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
