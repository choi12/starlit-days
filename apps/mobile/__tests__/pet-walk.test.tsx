// 내 방 펫이 7초 쉬고 걸어가며, 걷다가 멈췄다 풀리면 처음 걸음으로 돌아가지 않고 걷던 걸음부터 이어 가는지 확인하는 테스트
import { act, renderHook } from '@testing-library/react-native';

import { useWalk } from '../src/room/residents';

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('걷다가 멈췄다 풀리면 걷던 걸음부터 이어 걷고, 쉬다가 멈췄다 풀리면 다시 7초 쉰다', async () => {
  const arrive = jest.fn();
  const { result, rerender, unmount } = await renderHook(
    ({ paused }: { paused: boolean }) => useWalk(true, 3, paused, arrive),
    { initialProps: { paused: false } },
  );
  await wait(7000 + 130);
  expect(result.current).toEqual({ spot: 0, step: 2 });

  // 걷는 중에 멈추면 그 자리에 서 있다
  await rerender({ paused: true });
  await wait(20000);
  expect(result.current).toEqual({ spot: 0, step: 2 });
  // 풀리면 다음 걸음부터 이어 가서 닿는다
  await rerender({ paused: false });
  await wait(130);
  expect(result.current).toEqual({ spot: 0, step: 3 });
  await wait(130);
  expect(result.current).toEqual({ spot: 1, step: 0 });
  expect(arrive).toHaveBeenCalledTimes(1);

  // 쉬는 중에 멈췄다 풀리면 다시 7초 쉬고 떠난다
  await rerender({ paused: true });
  await rerender({ paused: false });
  await wait(6999);
  expect(result.current).toEqual({ spot: 1, step: 0 });
  await wait(1);
  expect(result.current).toEqual({ spot: 1, step: 1 });
  await unmount();
});
