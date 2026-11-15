// 구글 로그인 버튼. 구글 브랜딩 지침의 밝은 테마(흰 바탕, 회색 테두리, 공식 G 로고)를 지켜 앱의 알약형 버튼으로 그린다
import { Image, Pressable, StyleSheet } from 'react-native';
import { fonts } from '../ui/styles';
import { Text } from '../ui/text';

// 구글 로그인 버튼 자산 묶음(signin-assets.zip)의 1·2·3배 그림에서 G 칸만 잘랐다. 지침대로 크기·색을 바꾸지 않는다
const G_LOGO = require('../../assets/images/google-g.png');

// 지침의 밝은 테마 색
const BRAND = { fill: '#ffffff', stroke: '#747775', text: '#1f1f1f' };

export function GoogleButton({
  onPress,
  disabled,
}: {
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={[local.button, disabled && local.disabled]}
    >
      <Image source={G_LOGO} style={local.logo} />
      <Text style={local.label}>Google로 계속하기</Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  button: {
    alignSelf: 'stretch',
    minHeight: 52,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: BRAND.stroke,
    backgroundColor: BRAND.fill,
  },
  // 지침의 1배 G 로고 크기
  logo: { width: 20, height: 20 },
  // 지침 글꼴(Google Sans Medium)은 한글이 정해져 있지 않아 앱 버튼과 같은 프리텐다드 굵게로 쓴다
  label: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: BRAND.text,
  },
  disabled: { opacity: 0.4 },
});
