// 앱이 그리는 공통 확인 창이 확인·취소에 따라 답하고, 토스트가 잠깐 보였다가 사라지는지 확인하는 테스트
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { confirm } from '../src/ui/confirm';
import { DialogHost, TOAST_MS, showToast } from '../src/ui/dialog';

test('확인 창은 제목·설명과 두 버튼을 보이고, 누른 버튼대로 답한 뒤 닫힌다', async () => {
  await render(<DialogHost />);

  let answer: Promise<boolean>;
  await act(async () => {
    answer = confirm('할 일을 지울까요?', '지운 할 일은 사라져요.', '지우기');
  });
  expect(screen.getByText('할 일을 지울까요?')).toBeVisible();
  expect(screen.getByText('지운 할 일은 사라져요.')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: '지우기' }));
  await expect(answer!).resolves.toBe(true);
  expect(screen.queryByText('할 일을 지울까요?')).toBeNull();

  await act(async () => {
    answer = confirm('이웃을 바꿀까요?', '', '바꾸기');
  });
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  await expect(answer!).resolves.toBe(false);
});

test('무엇에 하는 일인지(subject)를 주면 설명과 나눠 따로 보인다', async () => {
  await render(<DialogHost />);
  await act(async () => {
    void confirm(
      '물건을 버릴까요?',
      '버린 물건은 되돌릴 수 없어요.',
      '버리기',
      '자기 전 일기 쓰기',
    );
  });
  expect(screen.getByText('자기 전 일기 쓰기')).toBeVisible();
  expect(screen.getByText('버린 물건은 되돌릴 수 없어요.')).toBeVisible();
});

test('창이 떠 있는 동안 새 확인 창을 열면 앞 창은 취소로 끝난다', async () => {
  await render(<DialogHost />);
  let first: Promise<boolean>;
  await act(async () => {
    first = confirm('첫 창', '', '확인');
  });
  await act(async () => {
    void confirm('둘째 창', '', '확인');
  });
  await expect(first!).resolves.toBe(false);
  expect(screen.getByText('둘째 창')).toBeVisible();
});

test('호스트가 없으면 확인 창은 취소로 끝난다', async () => {
  await expect(confirm('창', '', '확인')).resolves.toBe(false);
});

test('토스트는 잠깐 보였다가 사라진다', async () => {
  jest.useFakeTimers();
  await render(<DialogHost />);
  await act(async () => showToast('저장했어요.'));
  expect(screen.getByText('저장했어요.')).toBeVisible();
  await act(async () => jest.advanceTimersByTime(TOAST_MS));
  expect(screen.queryByText('저장했어요.')).toBeNull();
  await screen.unmount();
  jest.useRealTimers();
});
