// 핸들을 넣는 입력 칸(친구 화면 검색 칸, 핸들 화면)이 같이 쓰는 키보드 설정. 영문·숫자·밑줄만 받으니 영문 자판을 띄우고 고치기·추천을 끈다
import { Platform, type TextInputProps } from 'react-native';

export const handleInputProps: TextInputProps = {
  autoCapitalize: 'none',
  autoCorrect: false,
  autoComplete: 'off',
  spellCheck: false,
  // iOS는 한글 자판으로 바꿀 수 없는 영문 자판, Android는 추천 단어가 없는 영문 자판이다
  keyboardType: Platform.select({
    ios: 'ascii-capable',
    android: 'visible-password',
    default: 'default',
  }),
};
