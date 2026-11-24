// 도트 그림의 칸 엔진과, 사람의 표정·펫·건물·창문·별·달이 빠진 색 없이 그려지는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AVATARS,
  INK,
  PET_KINDS,
  avatarPerson,
  layer,
  moon,
  paths,
  pet,
  spark,
  sprite,
  star,
  tower,
  towerWindow,
  windowPane,
  windowView,
  type Expression,
  type Grid,
  type PetKind,
  type WindowKind,
  type WindowView,
} from '../src/index.ts';

// 팔레트에 없는 글자는 sprite가 이 색으로 칠한다
const MISSING = '#f0f';
const EXPRESSIONS: Expression[] = ['default', 'happy', 'calm', 'blink'];
const petKinds = Object.keys(PET_KINDS) as PetKind[];

const size = (g: Grid) => [g[0].length, g.length];
function assertDrawn(g: Grid, label: string) {
  const cells = g.flat();
  assert.ok(
    cells.every((c) => c !== MISSING),
    `${label}: 팔레트에 없는 글자가 있다`,
  );
  assert.ok(
    cells.some((c) => c !== null),
    `${label}: 칠한 칸이 없다`,
  );
  assert.ok(
    g.every((r) => r.length === g[0].length),
    `${label}: 줄마다 폭이 다르다`,
  );
}

test('sprite는 글자를 팔레트 색으로 바꾸고 바깥에 1칸 윤곽선을 두른다', () => {
  const g = sprite(3, 3, [layer(1, ['.a'])], { a: '#123456' });
  assert.deepEqual(g, [
    [null, INK, null],
    [INK, '#123456', INK],
    [null, INK, null],
  ]);
});

test('sprite에 윤곽선 null을 주면 두르지 않고, 팔레트에 없는 글자는 표시 색으로 칠한다', () => {
  assert.deepEqual(sprite(2, 1, [layer(0, ['az'])], { a: '#111111' }, null), [
    ['#111111', MISSING],
  ]);
});

test('paths는 같은 색이 이어지는 칸을 하나로 묶는다', () => {
  const g: Grid = [['#aaa', '#aaa', null, '#bbb']];
  assert.equal(
    paths([...g, ['#aaa', null, null, null]]),
    '<path fill="#aaa" d="M0 0h2v1h-2zM0 1h1v1h-1z"/>' +
      '<path fill="#bbb" d="M3 0h1v1h-1z"/>',
  );
});

test('몸마다 처음 모습을 표정마다 24×32칸으로 그린다', () => {
  for (const [sex, avatar] of Object.entries(DEFAULT_AVATARS))
    for (const e of EXPRESSIONS) {
      const g = avatarPerson(avatar, e);
      assert.deepEqual(size(g), [24, 32], sex);
      assertDrawn(g, `${sex} ${e}`);
    }
});

test('모든 펫을 모든 눈·입·숨쉬기로 그린다', () => {
  for (const kind of petKinds)
    for (const eyes of ['open', 'blink', 'happy', 'sparkle'] as const)
      for (const mouth of [undefined, 'open', 'rest'] as const)
        for (const squash of [false, true])
          assertDrawn(
            pet(kind, { eyes, mouth, squash }),
            `${kind} ${eyes} ${mouth} ${squash}`,
          );
});

test('반짝 눈은 기본 눈과 같은 크기의 펫에 두 눈마다 흰 반짝임 한 칸을 넣는다', () => {
  for (const kind of petKinds) {
    const open = pet(kind),
      sparkle = pet(kind, { eyes: 'sparkle' });
    assert.deepEqual(size(sparkle), size(open), kind);
    const white = sparkle
      .flatMap((row, y) =>
        row.flatMap((c, x) => (c === '#ffffff' ? [[x, y]] : [])),
      )
      .sort(([a], [b]) => a - b);
    assert.equal(white.length, 2, `${kind} 흰 칸 수`);
    // 두 반짝임은 같은 줄에서 펫 몸 가운데의 양쪽에 있다
    assert.equal(white[0][1], white[1][1], kind);
    const body = sparkle[white[0][1]].flatMap((c, x) => (c ? [x] : []));
    const mid = (body[0] + body[body.length - 1]) / 2;
    assert.ok(white[0][0] < mid && white[1][0] > mid, kind);
  }
});

test('반짝 눈의 노란 반짝이는 머리 위 양쪽에 있고 펫 칸과 대각선으로도 닿지 않는다', () => {
  for (const kind of petKinds) {
    const g = pet(kind, { eyes: 'sparkle' });
    const [left, right] = PET_KINDS[kind].sparkles;
    assert.ok(left[0] < right[0], kind);
    for (const [sx, sy] of [left, right]) {
      spark(3).forEach((row, y) =>
        row.forEach((c, x) => {
          if (!c) return;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++)
              assert.ok(
                !g[sy + y + dy]?.[sx + x + dx],
                `${kind} 반짝이 (${sx},${sy})가 펫 칸에 닿는다`,
              );
        }),
      );
      // 맨 아래 칸이 펫 그림의 윗부분(머리)보다 높다
      const top = g.findIndex((row) => row.some(Boolean));
      assert.ok(sy + 2 <= top + 2, `${kind} 반짝이가 머리 옆으로 내려왔다`);
    }
  }
});

test('잠든 펫은 위쪽 빈자리에 z를 띄운다', () => {
  const awake = pet('cat', { eyes: 'blink' }),
    asleep = pet('cat', { eyes: 'blink', zzz: true });
  assert.deepEqual(size(asleep), size(awake));
  assert.ok(asleep.slice(0, 4).flat().some(Boolean));
  assert.ok(!awake.slice(0, 3).flat().some(Boolean));
});

test('건물·창문·별·달 그림을 빠진 색 없이 그린다', () => {
  assertDrawn(tower(), 'tower');
  assertDrawn(star(), 'star');
  assertDrawn(moon(), 'moon');
  const kinds: WindowKind[] = ['off', 'on', 'cream', 'lamp', 'mine'];
  for (const kind of kinds) assertDrawn(windowPane(kind, 11, 12), kind);
  const views: WindowView[] = ['curtain', 'person', 'cat', 'plant', 'mine'];
  for (const view of views) assertDrawn(windowView(view, 11, 12, 0), view);
});

test('건물에 불 켤 창문을 주면 그 창문 자리만 바뀌고, 잘라 낸 창문과 같다', () => {
  const base = tower();
  const lit = tower([[1, 0]]);
  const { x, y, grid } = towerWindow(1, 0);
  assertDrawn(lit, 'tower lit');
  let changed = 0;
  base.forEach((r, j) =>
    r.forEach((c, i) => {
      const inside =
        i >= x && i < x + grid[0].length && j >= y && j < y + grid.length;
      if (c !== lit[j][i]) {
        changed++;
        assert.ok(inside, `창문 밖 (${i}, ${j})이 바뀌었다`);
      }
      if (inside) assert.equal(grid[j - y][i - x], lit[j][i]);
    }),
  );
  assert.ok(changed > 0, '꺼진 창문이 켜지지 않았다');
  // 이미 켜진 창문은 그대로다
  assert.deepEqual(tower([[0, 0]]), base);
});
