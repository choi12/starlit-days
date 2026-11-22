// 방 꾸미기의 아이템마다 방이 빈칸·빠진 색 없이 그려지고 고른 부분만 바뀌며, 기본 꾸미기는 꾸미기를 주지 않은 방과 같고,
// 벽은 밝고 바닥은 캐릭터 윤곽선과 대비가 있으며, parseRoomStyle이 아는 이름만 받고, 기본 아이템만 공짜인지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ROOM_STYLE,
  INK,
  ROOM_CURTAINS,
  ROOM_FLOORS,
  ROOM_MIN_H,
  ROOM_PATTERNS,
  ROOM_RUGS,
  ROOM_WALLS,
  parseRoomStyle,
  roomBackground,
  roomLayout,
  roomStylePrice,
  wallSwatch,
  type Grid,
  type RoomStyle,
} from '../src/index.ts';

const TABLES = {
  wall: ROOM_WALLS,
  pattern: ROOM_PATTERNS,
  floor: ROOM_FLOORS,
  rug: ROOM_RUGS,
  curtain: ROOM_CURTAINS,
};
type Part = keyof RoomStyle;
const PARTS = Object.keys(TABLES) as Part[];
const HEX = /^#[0-9a-f]{6}$/;

// 한 부분만 기본에서 바꾼 꾸미기 모두(기본 아이템 포함)
const variants = PARTS.flatMap((part) =>
  Object.keys(TABLES[part]).map((key) => ({
    part,
    key,
    style: { ...DEFAULT_ROOM_STYLE, [part]: key } as RoomStyle,
  })),
);

// 가장 낮은 방부터 긴 화면까지, 390dp 휴대폰(130×254칸 위 36)을 포함한다
const SIZES = [
  { w: 120, h: ROOM_MIN_H, top: 0 },
  { w: 121, h: 16 + ROOM_MIN_H + 25, top: 16 },
  { w: 130, h: 254, top: 36 },
  { w: 160, h: 32 + ROOM_MIN_H + 90, top: 32 },
];

// 그 부분의 기본 아이템이 쓰는 색. 벽지 무늬는 벽 바탕과 무늬 색이다
function defaultColors(part: Part): Set<string> {
  const d = DEFAULT_ROOM_STYLE;
  if (part === 'pattern') {
    const wall = ROOM_WALLS[d.wall];
    return new Set([wall.base, wall.pattern]);
  }
  const entry = TABLES[part][d[part] as never] as Record<string, unknown>;
  return new Set(
    Object.values(entry).filter(
      (c): c is string => typeof c === 'string' && HEX.test(c),
    ),
  );
}

const lin = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) =>
    lin(parseInt(hex.slice(i, i + 2), 16) / 255),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('아이템마다 여러 화면 크기에서 배경을 w×h칸에 빈칸·빠진 색 없이 그린다', () => {
  for (const { part, key, style } of variants)
    for (const { w, h, top } of SIZES) {
      const g = roomBackground(roomLayout(w, h, top), 3, [], style);
      const name = `${part} ${key} ${w}×${h} 위 ${top}`;
      assert.deepEqual([g[0].length, g.length], [w, h], name);
      assert.ok(
        g.every((row) => row.length === w),
        `${name}: 줄마다 폭이 다르다`,
      );
      assert.ok(
        g.flat().every((c) => typeof c === 'string' && HEX.test(c)),
        `${name}: 빈칸이나 색이 아닌 칸이 있다`,
      );
    }
});

test('기본 꾸미기는 꾸미기를 주지 않은 방과 같다', () => {
  for (const { w, h, top } of SIZES) {
    const l = roomLayout(w, h, top);
    assert.deepEqual(
      roomBackground(l, 3, [{ kind: 'pot', slot: 0, days: 9 }]),
      roomBackground(
        l,
        3,
        [{ kind: 'pot', slot: 0, days: 9 }],
        DEFAULT_ROOM_STYLE,
      ),
    );
  }
});

test('한 부분을 바꾸면 그 부분의 기본 색 칸만 바뀌고, 같은 부분의 아이템끼리는 다르게 그려진다', () => {
  const l = roomLayout(130, 254, 36);
  const base = roomBackground(l, 3);
  const drawn = new Map<Part, Set<string>>();
  for (const { part, key, style } of variants) {
    const g = roomBackground(l, 3, [], style);
    const allowed = defaultColors(part);
    let changed = 0;
    g.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === base[y][x]) return;
        changed++;
        assert.ok(
          allowed.has(base[y][x] ?? ''),
          `${part} ${key}: 다른 부분 (${x}, ${y}) ${base[y][x]}가 바뀐다`,
        );
      }),
    );
    if (key !== DEFAULT_ROOM_STYLE[part])
      assert.ok(changed > 0, `${part} ${key}: 기본과 같다`);
    const seen = drawn.get(part) ?? new Set<string>();
    seen.add(JSON.stringify(g));
    drawn.set(part, seen);
  }
  for (const part of PARTS)
    assert.equal(
      drawn.get(part)?.size,
      Object.keys(TABLES[part]).length,
      `${part} 아이템끼리 같은 그림이 있다`,
    );
});

test('벽은 어두운 상태 표시줄 글자와 대비가 7 이상(밝은 벽)이고, 바닥은 캐릭터 윤곽선과 대비가 4.5 이상이다', () => {
  for (const [key, wall] of Object.entries(ROOM_WALLS))
    assert.ok(contrast(wall.base, INK) >= 7, `벽 ${key}`);
  for (const [key, floor] of Object.entries(ROOM_FLOORS))
    assert.ok(contrast(floor.base, INK) >= 4.5, `바닥 ${key}`);
});

test('모르는 이름(앱보다 새 서버가 준 것)의 부분은 기본 아이템으로 그린다', () => {
  const l = roomLayout(121, 238, 32);
  const base = roomBackground(l, 0);
  for (const part of PARTS)
    for (const key of ['neon', 'toString', ''])
      assert.deepEqual(
        roomBackground(l, 0, [], { ...DEFAULT_ROOM_STYLE, [part]: key }),
        base,
        `${part} ${key}`,
      );
});

test('벽 아이템 그림은 w×h칸에 그 벽의 바탕과 무늬 색만 쓰고, 무늬마다 다르게 그려진다', () => {
  for (const [wall, colors] of Object.entries(ROOM_WALLS)) {
    const swatches: Grid[] = Object.keys(ROOM_PATTERNS).map((pattern) =>
      wallSwatch({ wall, pattern } as RoomStyle, 16, 12),
    );
    for (const g of swatches) {
      assert.deepEqual([g[0].length, g.length], [16, 12], wall);
      const used = new Set(g.flat());
      assert.deepEqual(used, new Set([colors.base, colors.pattern]), wall);
    }
    assert.equal(
      new Set(swatches.map((g) => JSON.stringify(g))).size,
      swatches.length,
      wall,
    );
  }
});

test('parseRoomStyle은 표에 있는 이름만 받고 아는 칸만 돌려준다', () => {
  for (const { style } of variants)
    assert.deepEqual(parseRoomStyle(style), style);
  assert.deepEqual(
    parseRoomStyle({ ...DEFAULT_ROOM_STYLE, extra: 'ignored' }),
    DEFAULT_ROOM_STYLE,
  );
  for (const value of [
    null,
    undefined,
    'lilac',
    [],
    {},
    { ...DEFAULT_ROOM_STYLE, wall: undefined },
    { ...DEFAULT_ROOM_STYLE, wall: '#c4b7e7' },
    { ...DEFAULT_ROOM_STYLE, pattern: 'plaid' },
    { ...DEFAULT_ROOM_STYLE, floor: 'toString' },
    { ...DEFAULT_ROOM_STYLE, rug: 3 },
    { ...DEFAULT_ROOM_STYLE, curtain: 'Pink' },
  ])
    assert.equal(parseRoomStyle(value), null, JSON.stringify(value));
});

test('기본 꾸미기의 아이템만 공짜이고 다른 아이템은 1별 이상의 정수 값이며, roomStylePrice는 표의 값을 준다', () => {
  for (const { part, key } of variants) {
    const { price } = (TABLES[part] as Record<string, { price: number }>)[key];
    assert.equal(roomStylePrice(part, key), price, `${part} ${key}`);
    if (key === DEFAULT_ROOM_STYLE[part]) assert.equal(price, 0, part);
    else assert.ok(Number.isInteger(price) && price >= 1, `${part} ${key}`);
  }
  for (const [part, name] of [
    ['wall', 'neon'],
    ['wall', 'toString'],
    ['door', 'lilac'],
    ['toString', 'lilac'],
    ['', ''],
  ])
    assert.equal(roomStylePrice(part, name), null, `${part} ${name}`);
});
