// 앱 화면이 쓰는 글자 컴포넌트. 한글 문장이 낱말 중간에서 끊기지 않게 iOS·웹의 줄바꿈 방식을 정한다
import {
  // 이 파일만 react-native의 Text를 직접 쓴다(eslint.config.mjs)
  Text as NativeText,
  Platform,
  type TextProps,
  type TextStyle,
} from 'react-native';

// react-native-web은 CSS word-break를 받지만 RN 타입에는 없다
const keepAll =
  Platform.OS === 'web'
    ? ({ wordBreak: 'keep-all' } as unknown as TextStyle)
    : undefined;

// Android는 RN에 단어 단위 줄바꿈 설정이 없어 기기 기본값을 따른다(글자 단위로 끊길 수 있다)
export function Text({ style, ...props }: TextProps) {
  return (
    <NativeText
      lineBreakStrategyIOS="hangul-word"
      {...props}
      style={[keepAll, style]}
    />
  );
}
