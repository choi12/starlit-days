// 누르면 설명이 뜨는 상태 상자 안의 작은 동그란 물음표 단추 모양
import { StyleSheet, View } from 'react-native';
import { colors, fonts } from './styles';
import { Text } from './text';

export function HelpDot() {
  return (
    <View style={local.dot} aria-hidden>
      <Text style={local.mark}>?</Text>
    </View>
  );
}

const local = StyleSheet.create({
  dot: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.tabOff,
  },
  mark: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: colors.ink,
  },
});
