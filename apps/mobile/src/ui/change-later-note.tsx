// 가입 단계 화면(캐릭터·닉네임·하루 시각) 주 버튼 위에 두는 「언제든 설정에서 바꿀 수 있어요」 안내.
// 가입 중에는 돌아가기가 없어서, 고른 것을 나중에 바꿀 수 있다는 것을 강조색(노랑) 느낌표와 글자로 눈에 띄게 알린다.
// 빨강은 오류 문구 색이라 쓰지 않는다
import { StyleSheet, View } from 'react-native';
import { colors, fonts } from './styles';
import { Text } from './text';

export function ChangeLaterNote() {
  return (
    <View style={local.row}>
      {/* 「?」 단추(HelpDot)와 같은 크기의 동그란 느낌표 */}
      <View style={local.dot} aria-hidden>
        <Text style={local.mark}>!</Text>
      </View>
      <Text style={local.text}>언제든 설정에서 바꿀 수 있어요.</Text>
    </View>
  );
}

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  mark: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.accent,
  },
});
