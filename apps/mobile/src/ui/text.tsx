// 앱 화면이 쓰는 글자·입력 칸 컴포넌트. 한글 문장이 낱말 중간에서 끊기지 않게 iOS·웹의 줄바꿈 방식을 정하고, 기기 글자 크기 설정은 따르지 않는다
import {
  // 이 파일만 react-native의 Text·TextInput을 직접 쓴다(eslint.config.mjs)
  Text as NativeText,
  TextInput as NativeTextInput,
  Platform,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';

// react-native-web은 CSS word-break를 받지만 RN 타입에는 없다
const keepAll =
  Platform.OS === 'web'
    ? ({ wordBreak: 'keep-all' } as unknown as TextStyle)
    : undefined;

// 글자를 키우지 않는다. 도트 글꼴(갈무리)은 12·15의 배수 크기에서만 또렷하고, 탭 바·알약·리본·배지는 높이가 정해져 있다.
// Android는 RN에 단어 단위 줄바꿈 설정이 없어 기기 기본값을 따른다(글자 단위로 끊길 수 있다)
export function Text({ style, ...props }: TextProps) {
  return (
    <NativeText
      lineBreakStrategyIOS="hangul-word"
      allowFontScaling={false}
      {...props}
      style={[keepAll, style]}
    />
  );
}

// 입력 칸도 화면 글자와 같이 기기 글자 크기를 따르지 않는다
export function TextInput(props: TextInputProps) {
  return <NativeTextInput allowFontScaling={false} {...props} />;
}
