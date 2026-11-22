// 「내 방」을 열 때 떨어뜨릴 별을 마지막으로 본 별 수로 정하고, 그 수를 기기에 회원마다 두며, 별이 많아도 짧게 떨어지는지 확인하는 테스트
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearSeenStars,
  loadSeenStars,
  saveSeenStars,
} from '../src/room/seen-stars';
import {
  DROP_BUDGET_MS,
  DROP_START_MS,
  FALL_FRAME_MS,
  FASTEST_FRAME_MS,
  LAND_MS,
  dropFrames,
  planDrop,
} from '../src/room/star-drop';

beforeEach(() => AsyncStorage.clear());

describe('떨어뜨릴 별', () => {
  test('마지막으로 본 뒤 새로 모은 별만 떨어뜨린다', () => {
    expect(planDrop(3, 5)).toEqual({ from: 3, to: 5 });
    expect(planDrop(15, 17)).toEqual({ from: 15, to: 17 });
    expect(planDrop(5, 5)).toBeNull();
  });

  test('본 적이 없으면 지금 병에 든 별만 떨어뜨린다(가득 찬 병은 그대로 둔다)', () => {
    expect(planDrop(null, 3)).toEqual({ from: 0, to: 3 });
    expect(planDrop(null, 37)).toEqual({ from: 32, to: 37 });
    expect(planDrop(null, 32)).toBeNull();
    expect(planDrop(null, 0)).toBeNull();
  });

  test('새 별이 병 하나보다 많으면 마지막 병 하나만큼만 떨어뜨린다', () => {
    expect(planDrop(0, 40)).toEqual({ from: 24, to: 40 });
    expect(planDrop(10, 26)).toEqual({ from: 10, to: 26 });
  });

  test('체크를 풀어 별이 줄었으면 떨어뜨리지 않는다', () => {
    expect(planDrop(9, 4)).toBeNull();
  });
});

describe('마지막으로 본 별 수', () => {
  test('회원마다 따로 저장하고 읽고 지운다', async () => {
    await saveSeenStars(7, 12);
    await saveSeenStars(8, 0);
    expect(await loadSeenStars(7)).toBe(12);
    expect(await loadSeenStars(8)).toBe(0);
    expect(await loadSeenStars(9)).toBeNull();

    await clearSeenStars(7);
    expect(await loadSeenStars(7)).toBeNull();
    expect(await loadSeenStars(8)).toBe(0);
  });

  test('저장한 값이 수가 아니거나 저장소를 쓰지 못하면 없는 것으로 보고, 알리지 않는다', async () => {
    await AsyncStorage.setItem('seen-stars:7', 'abc');
    expect(await loadSeenStars(7)).toBeNull();
    await AsyncStorage.setItem('seen-stars:7', '-1');
    expect(await loadSeenStars(7)).toBeNull();

    const broken = new Error('막힌 저장소');
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(broken);
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(broken);
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(broken);
    expect(await loadSeenStars(7)).toBeNull();
    await expect(saveSeenStars(7, 3)).resolves.toBeUndefined();
    await expect(clearSeenStars(7)).resolves.toBeUndefined();
  });
});

describe('떨어지는 시간', () => {
  // 마지막 장 뒤 쌓이는 시간까지 더한 전체 시간(ms)
  const total = (plan: { from: number; to: number }) =>
    dropFrames(plan).reduce((sum, [wait]) => sum + wait, 0) + LAND_MS;

  test('별이 적으면 보통 빠르기로 떨어진다', () => {
    const frames = dropFrames({ from: 0, to: 2 });
    expect(frames[1][0]).toBe(FALL_FRAME_MS);
  });

  test('새 별이 많아도 한도 안(시작 0.7초 + 2.2초 안팎)에 끝나고, 한 장은 16ms보다 짧지 않다', () => {
    const frames = dropFrames({ from: 0, to: 15 });
    expect(total({ from: 0, to: 15 })).toBeLessThanOrEqual(
      DROP_START_MS + DROP_BUDGET_MS + LAND_MS + 200,
    );
    expect(
      Math.min(...frames.slice(1).map(([wait]) => wait)),
    ).toBeGreaterThanOrEqual(FASTEST_FRAME_MS);
    // 보통 빠르기라면 7초가 넘는다
    expect(total({ from: 0, to: 15 })).toBeLessThan(4000);
  });
});
