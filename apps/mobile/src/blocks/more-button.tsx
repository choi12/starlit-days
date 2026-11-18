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
  // 자리와 바탕. 점의 배치는 이 버튼이 정한다
  style?: StyleProp<ViewStyle>;
};

export function MoreButton({
  label,
  onPress,
  color = colors.muted,
  style,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={[style, local.button]}
    >
      {[0, 1, 2].map((i) => (
        <View key={i} style={[local.dot, { backgroundColor: color }]} />
      ))}
    </Pressable>
  );
}

const local = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dot: {
    width: 4,
    height: 4,
  },
});
