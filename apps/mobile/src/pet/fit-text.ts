// 두 줄 이상으로 넘어간 말을 줄마다 끝 공백을 지우고 줄바꿈을 직접 넣어 다시 쓰는 훅. iOS·Android는 글자 배치 이벤트(onTextLayout)가
// 주는 줄의 글자를 쓴다(웹은 fit-text.web.ts, 같이 쓰는 부분은 broken-text.ts)
import type { TextLayoutEvent } from 'react-native';
import { breakLines, useBrokenText, type FitText } from './broken-text';

export function useFitText(text: string): FitText {
  const { shown, remember } = useBrokenText(text);
  return {
    shown,
    textProps: {
      onTextLayout: ({ nativeEvent: { lines } }: TextLayoutEvent) =>
        remember(breakLines(lines.map((line) => line.text))),
    },
  };
}
