// 앱 「이웃」 탭 건물이 여러 화면 크기에서 빈칸 없이 그려지고, 창문이 칸 번호대로 제자리에 켜짐·꺼짐·빈 방으로 그려지며, 반짝이는 별이 하늘에 있는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDING_CORE_W,
  BUILDING_MIN_H,
  BUILDING_NEIGHBORS,
  ROOM_CORE_W,
  ROOM_MIN_H,
  buildingBackground,
  buildingLayout,
  friendWindow,
  twinkle,
  windowPane,
  type BuildingLayout,
  type Grid,
  type RoomSlot,
} from '../src/index.ts';

// 팔레트에 없는 글자는 sprite가 이 색으로 칠한다
const MISSING = '#f0f';
// 하늘 띠 색과 흩뿌린 별 색
const SKY = ['#150f3a', '#1a1345', '#201852', '#271e5e'];
const SKY_STARS = ['#ffffff', '#cfc6ff'];
// 차도와 가운데 점선 색
const ROAD = '#1f1a45';
const ROAD_LINE = '#5a55a8';

// 폭(가운데 120칸 + 남는 칸), 위 덮인 칸, 높이(가장 낮은 화면부터 긴 화면까지)
const SIZES = [120, 121, 125, 128, 160].flatMap((w) =>
  [0, 27, 37].flatMap((top) =>
    [0, 1, 25, 60, 90].map((extra) => ({
      w,
      top,
      h: top + BUILDING_MIN_H + extra,
    })),
  ),
);
const label = ({ w, h, top }: { w: number; h: number; top: number }) =>
  `${w}×${h} 위 ${top}`;

const N = BUILDING_NEIGHBORS;
const states = (fn: (i: number) => boolean | null) =>
  Array.from({ length: N }, (_, i) => fn(i));
const ALL_ON = states(() => true);
const ALL_OFF = states(() => false);
const ALL_EMPTY = states(() => null);
const MIXED = states((i) => (i % 3 === 0 ? true : i % 3 === 1 ? false : null));

// 창문 칸을 사방 d칸 넓힌 자리(틀·창턱까지)
const grow = (r: RoomSlot, d: number): RoomSlot => ({
  x: r.x - d,
  y: r.y - d,
  w: r.w + d * 2,
  h: r.h + d * 2,
});
const overlaps = (a: RoomSlot, b: RoomSlot) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const has = (r: RoomSlot, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
// 두 그림에서 색이 다른 칸
const diff = (a: Grid, b: Grid) =>
  a.flatMap((row, y) =>
    row.flatMap((c, x) => (c === b[y][x] ? [] : [{ x, y }])),
  );
const cells = (g: Grid, r: RoomSlot) =>
  g.slice(r.y, r.y + r.h).map((row) => row.slice(r.x, r.x + r.w));

test('두 탭의 칸 크기가 같게 가운데 폭과 꼭 필요한 높이가 내 방과 같다', () => {
  assert.equal(BUILDING_CORE_W, ROOM_CORE_W);
  assert.equal(BUILDING_MIN_H, ROOM_MIN_H);
});

test('여러 화면 크기와 창문 상태로 배경을 w×h칸에 빈칸·빠진 색 없이 그린다', () => {
  for (const size of SIZES) {
    const l = buildingLayout(size.w, size.h, size.top);
    for (const [mine, n] of [
      [true, ALL_ON],
      [false, ALL_OFF],
      [false, ALL_EMPTY],
      [true, MIXED],
      [false, []],
    ] as const) {
      const g = buildingBackground(l, mine, n);
      const name = `${label(size)} 내 창문 ${mine}`;
      assert.deepEqual([g[0].length, g.length], [size.w, size.h], name);
      assert.ok(
        g.every((row) => row.length === size.w),
        `${name}: 줄마다 폭이 다르다`,
      );
      assert.ok(
        g.flat().every((c) => c !== null && c !== MISSING),
        `${name}: 빈칸이나 팔레트에 없는 글자가 있다`,
      );
    }
  }
});

test('창문은 이웃 칸 수만큼 있고, 틀까지 위 상태 표시 아래 화면 안에 서로 겹치지 않는다', () => {
  for (const size of SIZES) {
    const l = buildingLayout(size.w, size.h, size.top);
    assert.equal(l.neighbors.length, N);
    // 이웃 창문은 틀·창턱 1칸, 내 창문은 금빛 틀·창턱 3칸과 위의 별까지
    const frames = [
      ...l.neighbors.map((r) => grow(r, 1)),
      { ...grow(l.mine, 3), y: l.mine.y - 6, h: l.mine.h + 10 },
    ];
    frames.forEach((a, i) => {
      assert.ok(
        a.x >= 0 &&
          a.y >= size.top &&
          a.x + a.w <= l.w &&
          a.y + a.h <= l.groundY,
        `${label(size)} 창문 ${i}`,
      );
      frames
        .slice(i + 1)
        .forEach((b) => assert.ok(!overlaps(a, b), `${label(size)} 창문 ${i}`));
    });
  }
});

test('위 상태 표시가 덮는 곳은 하늘과 별뿐이다', () => {
  for (const size of SIZES) {
    const l = buildingLayout(size.w, size.h, size.top);
    const g = buildingBackground(l, true, MIXED);
    for (let y = 0; y < size.top; y++)
      assert.ok(
        g[y].every((c) => SKY.includes(c!) || SKY_STARS.includes(c!)),
        `${label(size)} ${y}줄`,
      );
  }
});

// 다른 칸은 그대로 두고 칸 하나만 바꿔 그려서, 그 칸의 창문 자리만 바뀌는지 본다
test('이웃 창문은 칸 번호의 자리에 켜짐·꺼짐·빈 방이 서로 다르게 그려진다', () => {
  const l = buildingLayout(121, 238, 37);
  for (const base of [ALL_OFF, ALL_EMPTY, ALL_ON]) {
    const g = buildingBackground(l, true, base);
    for (let i = 0; i < N; i++)
      for (const lit of [true, false, null]) {
        if (lit === base[i]) continue;
        const n = base.with(i, lit);
        const changed = diff(g, buildingBackground(l, true, n));
        const name = `칸 ${i}: ${base[i]} → ${lit}`;
        assert.ok(changed.length > 0, `${name}: 바뀐 칸이 없다`);
        assert.ok(
          changed.every(({ x, y }) => has(grow(l.neighbors[i], 1), x, y)),
          `${name}: 창문 밖이 바뀌었다`,
        );
      }
  }
});

test('켜진 이웃 창문은 칸마다 정해 둔 모습이고 이웃이 바뀌어도 같은 칸은 같은 모습이다', () => {
  const l = buildingLayout(121, 238, 37);
  const g = buildingBackground(l, true, ALL_ON);
  const looks = l.neighbors.map((r) => JSON.stringify(cells(g, r)));
  assert.ok(new Set(looks).size > 5, '켜진 창문 모습이 너무 적다');
  assert.deepEqual(
    cells(buildingBackground(l, false, MIXED), l.neighbors[0]),
    cells(g, l.neighbors[0]),
  );
});

test('칸 수보다 짧은 목록의 나머지 칸과 null은 빈 방으로 그린다', () => {
  const l = buildingLayout(121, 238, 37);
  assert.deepEqual(
    buildingBackground(l, true, [true, false]),
    buildingBackground(
      l,
      true,
      states((i) => (i === 0 ? true : i === 1 ? false : null)),
    ),
  );
});

test('내 창문은 켜짐·꺼짐에 따라 틀 안쪽만 바뀐다', () => {
  for (const size of SIZES) {
    const l = buildingLayout(size.w, size.h, size.top);
    const changed = diff(
      buildingBackground(l, true, MIXED),
      buildingBackground(l, false, MIXED),
    );
    assert.ok(changed.length > 0, label(size));
    assert.ok(
      changed.every(({ x, y }) => has(l.mine, x, y)),
      `${label(size)}: 틀 밖이 바뀌었다`,
    );
  }
});

test('차도가 넉넉하면 가운데에 점선을 긋고, 낮은 화면에는 긋지 않는다', () => {
  for (const size of SIZES) {
    const l = buildingLayout(size.w, size.h, size.top);
    const g = buildingBackground(l, true, MIXED);
    // 보도 8줄 아래가 차도다
    const road = g.slice(l.groundY + 8);
    const lined = road.filter((row) => row.includes(ROAD_LINE));
    if (road.length >= 5) {
      assert.equal(lined.length, 1, label(size));
      assert.ok(
        lined[0].includes(ROAD),
        `${label(size)}: 점선이 끊기지 않았다`,
      );
      assert.equal(
        road.indexOf(lined[0]),
        Math.floor(road.length / 2),
        `${label(size)}: 가운데가 아니다`,
      );
    } else assert.equal(lined.length, 0, label(size));
  }
});

test('반짝일 별은 둘레 한 칸까지 하늘이고 위 상태 표시 아래에 있다', () => {
  const t = twinkle();
  for (const size of SIZES) {
    const l: BuildingLayout = buildingLayout(size.w, size.h, size.top);
    const g = buildingBackground(l, true, MIXED);
    assert.ok(l.twinkles.length > 0);
    for (const s of l.twinkles) {
      const name = `${label(size)} 별 ${s.x},${s.y}`;
      assert.ok(s.y - 1 >= size.top && s.y + 1 < l.groundY, name);
      t.forEach((row, y) =>
        row.forEach((c, x) => {
          const cell = g[s.y - 1 + y][s.x - 1 + x];
          if (x === 1 && y === 1) assert.equal(cell, '#ffffff', name);
          else if (c) assert.ok(SKY.includes(cell!), `${name}: ${cell}`);
        }),
      );
    }
  }
});

test('친구 창문은 13×14칸에 빠진 색이 없고, 켜진 창은 틀을 두르고 가운데에 사람 그림자가 있으며, 꺼진 창은 틀 자리가 빈다', () => {
  const on = friendWindow(true);
  const off = friendWindow(false);
  for (const g of [on, off]) {
    assert.equal(g.length, 14);
    for (const row of g) {
      assert.equal(row.length, 13);
      assert.ok(!row.includes(MISSING));
    }
    // 맨 아랫줄은 창턱이다
    assert.ok(g[13].every((c) => c !== null));
  }
  assert.ok(on.flat().every((c) => c !== null));
  on.forEach((row, y) =>
    assert.deepEqual(row, [...row].reverse(), `켜진 창 ${y}줄 좌우`),
  );
  // 그림자가 있어 불만 켠 창과 다르다
  const pane = windowPane('on', 11, 12);
  assert.ok(pane.some((row, y) => row.some((c, x) => c !== on[y + 1][x + 1])));
  // 꺼진 창은 위·양옆 틀 자리를 비워 뒤 바탕이 보인다
  assert.ok(off[0].every((c) => c === null));
  for (let y = 0; y < 13; y++) {
    assert.equal(off[y][0], null, `${y}줄 왼쪽`);
    assert.equal(off[y][12], null, `${y}줄 오른쪽`);
  }
});
