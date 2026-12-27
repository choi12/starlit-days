// 웹 말풍선이 사파리처럼 줄 첫 글자에 앞줄 끝 사각형까지 주는 브라우저에서도 줄을 바르게 나누고, 다시 재도 그대로인지 확인하는 테스트
import { act, renderHook } from '@testing-library/react-native';
import type { LayoutChangeEvent } from 'react-native';

import { useFitText } from '../src/pet/fit-text.web';

const LINE = '나는 콩이야! 다른 이름으로 불러 줄래?';
const BROKEN = '나는 콩이야! 다른\n이름으로 불러 줄래?';
// 말풍선 폭이 모자라 「이름으로」부터 둘째 줄로 넘어간다
const SECOND = LINE.indexOf('이름으로');

const box = (left: number, top: number, width: number) =>
  ({ left, top, width }) as DOMRect;

// i번째 글자의 사각형들. 사파리(WebKit)는 줄 첫 글자에 앞줄 끝의 폭 0 사각형을 먼저 준다(iOS 26.5 시뮬레이터에서 잰 모양)
function safariRects(text: string, i: number): DOMRect[] {
  if (text[i] === '\n') return [box(90, 0, 0)];
  const top = i < SECOND ? 0 : 16;
  const own = box(i * 10, top, 10);
  return i === SECOND ? [box(90, 0, 0), own] : [own];
}

class FakeElement {
  isConnected = true;
  constructor(readonly text: string) {}
}

// 테스트는 iOS로 돌아 DOM이 없어서 줄을 재는 데 쓰는 것만 가짜로 둔다
const fakes = {
  Element: FakeElement,
  NodeFilter: { SHOW_TEXT: 4 },
  getComputedStyle: () => ({ font: '12px Galmuri11' }),
  document: {
    fonts: { check: () => true },
    createTreeWalker(node: FakeElement) {
      const nodes = [{ textContent: node.text }];
      return { nextNode: () => nodes.shift() ?? null };
    },
    createRange() {
      let text = '';
      let at = 0;
      const rects = () => safariRects(text, at);
      return {
        setStart(node: { textContent: string }, i: number) {
          text = node.textContent;
          at = i;
        },
        setEnd() {},
        getClientRects: rects,
        // 사각형을 모두 감싸므로 줄 첫 글자의 위쪽이 앞줄이 된다
        getBoundingClientRect: () =>
          box(
            0,
            Math.min(...rects().map((r) => r.top)),
            Math.max(...rects().map((r) => r.width)),
          ),
      };
    },
  },
};
const before = Object.keys(fakes).map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
);

beforeEach(() => {
  for (const [name, value] of Object.entries(fakes))
    Object.defineProperty(globalThis, name, { value, configurable: true });
});

afterEach(() => {
  for (const [name, descriptor] of before)
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete (globalThis as Record<string, unknown>)[name];
});

test('줄 첫 글자를 앞줄에 붙이지 않고, 여러 번 다시 재도 줄이 늘지 않는다', async () => {
  const { result } = await renderHook(() => useFitText(LINE));
  for (let times = 0; times < 3; times++) {
    const target = new FakeElement(result.current.shown);
    await act(async () =>
      result.current.textProps.onLayout?.({
        nativeEvent: { target },
      } as unknown as LayoutChangeEvent),
    );
    expect(result.current.shown).toBe(BROKEN);
  }
});
