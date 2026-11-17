// 펫 말풍선이 말이 두 줄로 넘어가면 줄마다 끝 공백을 지우고 줄바꿈을 넣어 다시 쓰는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';

import { SpeechBubble } from '../src/pet/speech-bubble';

const LINE = '할 일 하나에 별 하나! 같이 모아 보자';
const BROKEN = '할 일 하나에 별 하나!\n같이 모아 보자';
const bubble = (text: string) => (
  <SpeechBubble name="콩이" text={text} unit={3} tail="down" />
);
// 글자를 있는 그대로 찾는다(기본 찾기는 줄바꿈·공백을 하나로 접어 줄바꿈을 넣었는지 못 가린다)
const exact = { normalizer: (text: string) => text };
const shownText = (text: string) => screen.getByText(text, exact);
const layout = (shown: string, ...lines: string[]) =>
  fireEvent(shownText(shown), 'textLayout', {
    nativeEvent: { lines: lines.map((text) => ({ text, width: 100 })) },
  });

test('말이 두 줄로 넘어가면 줄을 바꾼 자리의 띄어쓰기를 지우고 줄바꿈을 넣는다', async () => {
  await render(bubble(LINE));
  await layout(LINE, '할 일 하나에 별 하나! ', '같이 모아 보자');
  expect(shownText(BROKEN)).toBeOnTheScreen();
  // 다시 쓴 말을 재도 그대로다
  await layout(BROKEN, '할 일 하나에 별 하나!\n', '같이 모아 보자');
  expect(shownText(BROKEN)).toBeOnTheScreen();
  // 말풍선이 읽는 말은 원래 말이다
  expect(screen.getByLabelText(`콩이, ${LINE}`)).toBeOnTheScreen();
});

test('한 줄이면 그대로 두고, 말이 바뀌면 앞의 줄바꿈을 쓰지 않는다', async () => {
  await render(bubble('불렀어?'));
  await layout('불렀어?', '불렀어?');
  expect(shownText('불렀어?')).toBeOnTheScreen();

  await screen.rerender(bubble(LINE));
  await layout(LINE, '할 일 하나에 별 하나! ', '같이 모아 보자');
  await screen.rerender(bubble('오늘 기분은 어때?'));
  expect(shownText('오늘 기분은 어때?')).toBeOnTheScreen();
});
