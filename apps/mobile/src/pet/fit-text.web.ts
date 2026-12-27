// 두 줄 이상으로 넘어간 말을 줄마다 끝 공백을 지우고 줄바꿈을 직접 넣어 다시 쓰는 훅의 웹판. react-native-web에는 글자 배치 이벤트가 없어서,
// 글자 상자가 놓이면(onLayout) 브라우저에서 글자마다 위치를 재어 줄을 나눈다
import type { LayoutChangeEvent } from 'react-native';
import { breakLines, useBrokenText, type FitText } from './broken-text';

// 글자마다 사각형의 위쪽 위치로 줄을 나눈다. 폭이 없는 글자(줄을 바꾼 자리의 띄어쓰기 등)는 앞 줄에 붙인다.
// 사파리(WebKit)는 줄 첫 글자에 앞줄 끝의 폭 0 사각형까지 준다. getBoundingClientRect는 둘을 감싸 첫 글자가 앞줄로 재어지고,
// 다시 잴 때마다 한 글자씩 떨어져 세로로 늘어서므로 폭이 있는 사각형만 본다
function lineTexts(node: Node): string[] {
  const lines: { top: number; text: string }[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const chars = text.textContent ?? '';
    for (let i = 0; i < chars.length; i++) {
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const rect = [...range.getClientRects()].find((r) => r.width > 0);
      const last = lines.at(-1);
      if (last && (!rect || Math.abs(rect.top - last.top) < 1))
        last.text += chars[i];
      else lines.push({ top: rect?.top ?? 0, text: chars[i] });
    }
  }
  return lines.map(({ text }) => text);
}

export function useFitText(text: string): FitText {
  const { shown, remember } = useBrokenText(text);
  return {
    shown,
    textProps: {
      onLayout: (event: LayoutChangeEvent) => {
        const node = (event.nativeEvent as { target?: unknown }).target;
        if (!(node instanceof Element)) return;
        const measure = () => {
          if (node.isConnected) remember(breakLines(lineTexts(node)));
        };
        // 글꼴은 글자 묶음 조각으로 받는다(fonts.web.ts). 조각이 오기 전에 재면 브라우저 글꼴로 나눈 줄이 남으니,
        // 이 말을 그리는 조각을 받은 뒤에 잰다
        const font = getComputedStyle(node).font;
        if (!font || document.fonts.check(font, text)) measure();
        else document.fonts.load(font, text).then(measure, measure);
      },
    },
  };
}
