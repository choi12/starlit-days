// 키울 물건 다섯 종류의 5단계 그림이 빠진 색 없이 같은 크기로 그려지고 단계마다 달라지며, 끝낸 날 수로 단계를 바르게 정하는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ITEM_STAGE_DAYS,
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  ROOM_ITEM_SLOTS,
  itemStage,
  roomItem,
  type ItemStage,
} from '../src/index.ts';

// 팔레트에 없는 글자는 sprite가 이 색으로 칠한다
const MISSING = '#f0f';
const STAGES: ItemStage[] = [0, 1, 2, 3, 4];

test('끝낸 날 수가 0·1·7·14·30일에 이르면 다음 단계가 되고 30일 뒤로는 마지막 단계에 머문다', () => {
  assert.deepEqual(ITEM_STAGE_DAYS, [0, 1, 7, 14, 30]);
  const cases = [
    [0, 0],
    [1, 1],
    [6, 1],
    [7, 2],
    [13, 2],
    [14, 3],
    [29, 3],
    [30, 4],
    [400, 4],
  ];
  for (const [days, stage] of cases)
    assert.equal(itemStage(days), stage, `${days}일`);
});

test('모든 물건은 다섯 단계 모두 빠진 색 없이 같은 크기로 그려지고, 단계마다 그림이 달라진다', () => {
  for (const kind of ROOM_ITEM_KINDS) {
    const grids = STAGES.map((stage) => roomItem(kind, stage));
    grids.forEach((g, stage) => {
      const label = `${kind} ${stage}단계`;
      assert.ok(
        g.flat().every((c) => c !== MISSING),
        `${label}: 팔레트에 없는 글자`,
      );
      assert.ok(
        g.flat().some((c) => c !== null),
        `${label}: 칠한 칸이 없다`,
      );
      assert.ok(
        g.every((row) => row.length === g[0].length),
        `${label}: 줄마다 폭이 다르다`,
      );
      assert.deepEqual(
        [g[0].length, g.length],
        [grids[0][0].length, grids[0].length],
        `${label}: 크기가 다르다`,
      );
      if (stage > 0)
        assert.notDeepEqual(g, grids[stage - 1], `${label}: 앞 단계와 같다`);
    });
  }
});

test('물건 종류마다 한글 이름과 방에 놓을 칸이 하나 이상 있다', () => {
  for (const kind of ROOM_ITEM_KINDS) {
    assert.ok(ROOM_ITEM_NAMES[kind], kind);
    assert.ok(ROOM_ITEM_SLOTS[kind] >= 1, kind);
  }
  assert.deepEqual(
    Object.keys(ROOM_ITEM_SLOTS).sort(),
    [...ROOM_ITEM_KINDS].sort(),
  );
});
