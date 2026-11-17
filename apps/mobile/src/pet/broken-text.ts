// 말풍선의 말을 줄마다 끝 공백을 지우고 줄바꿈을 넣어 다시 쓰는 데 같이 쓰는 형식과 함수. RN은 줄을 바꾼 글자 상자를 쓸 수 있는 최대 폭으로
// 잡아서 말풍선 오른쪽이 비고, 줄 폭에는 줄을 바꾼 자리의 띄어쓰기까지 들어간다. 줄바꿈만 있는 글자는 가장 긴 줄 폭이 된다.
// 플랫폼마다 줄을 재는 훅(fit-text.ts, fit-text.web.ts)이 쓴다(fit-text.web.ts가 ./fit-text를 가져오면 자기 자신이 와서 따로 둔다)
import { useState } from 'react';
import type { TextProps } from 'react-native';

export type FitText = {
  // 글자 컴포넌트에 쓸 말. 두 줄 이상이면 줄바꿈을 넣은 말이고, 재기 전이거나 한 줄이면 그대로다
  shown: string;
  // 글자 컴포넌트에 넘길 이벤트
  textProps: Pick<TextProps, 'onTextLayout' | 'onLayout'>;
};

// 줄마다 끝 공백을 지워 줄바꿈으로 잇는다. 한 줄이면 말이 그대로다
export const breakLines = (lines: readonly string[]): string =>
  lines.map((line) => line.replace(/\s+$/, '')).join('\n');

// text의 줄을 잰 결과(broken)를 기억하고, 같은 말이면 줄바꿈을 넣은 말을 쓴다
export function useBrokenText(text: string) {
  const [fit, setFit] = useState<{ text: string; broken: string } | null>(null);
  function remember(broken: string) {
    // 다시 쓴 말을 재면 같은 결과가 오므로 같으면 그대로 둔다(바꾸면 글자 배치가 끝없이 되풀이된다)
    setFit((now) =>
      now?.text === text && now.broken === broken ? now : { text, broken },
    );
  }
  return {
    shown: fit?.text === text ? fit.broken : text,
    remember,
  };
}
