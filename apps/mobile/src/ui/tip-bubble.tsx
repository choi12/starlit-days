// 장면 위에 뜨는 크림 말풍선(설명·이름표·안내). 둥근 판에 부드러운 그림자를 두고, 위나 아래로 작은 마름모 꼬리가 나와 가리키는 것을 짚는다
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts } from './styles';
import { Text } from './text';

// 꼬리(45도 돌린 네모)의 한 변과, 말풍선 밖으로 나오는 높이
const TAIL = 14;
export const TAIL_H = TAIL / 2 + 2;

type Props = {
  children: ReactNode;
  // 꼬리 방향. up이면 말풍선 위로 나와 위의 것을, down이면 아래의 것을 가리킨다
  tail: 'up' | 'down';
  // 말풍선 왼쪽에서 꼬리 가운데까지(dp)
  tailX: number;
  style?: StyleProp<ViewStyle>;
};

export function TipBubble({ children, tail, tailX, style }: Props) {
  const tailStyle = {
    left: Math.max(14, tailX) - TAIL / 2,
    ...(tail === 'up' ? { top: -TAIL / 2 } : { bottom: -TAIL / 2 }),
  };
  return (
    <View style={[local.bubble, style]}>
      {/* 꼬리를 먼저 그려 말풍선 안쪽 절반은 글자 바탕에 가린다 */}
      <View style={[local.tail, tailStyle]} pointerEvents="none" />
      {children}
    </View>
  );
}

// 말풍선 안의 글과 그 안의 굵은 말
export function TipText({ children }: { children: ReactNode }) {
  return <Text style={local.text}>{children}</Text>;
}

export function TipBold({ children }: { children: ReactNode }) {
  return <Text style={local.bold}>{children}</Text>;
}

const local = StyleSheet.create({
  bubble: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
    borderRadius: 16,
    backgroundColor: colors.paper,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  tail: {
    position: 'absolute',
    width: TAIL,
    height: TAIL,
    borderRadius: 3,
    backgroundColor: colors.paper,
    transform: [{ rotate: '45deg' }],
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  bold: {
    fontWeight: '700',
  },
});
