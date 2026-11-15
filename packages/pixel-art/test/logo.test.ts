// 앱 이름 도트 로고가 크림 글자·연보라 그림자·i 위 반짝이 별로 그려지고 글자 속 구멍은 비는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logo, spark } from '../src/index.ts';

const CREAM = '#fff4dc';
const SHADOW = '#7a70c2';

test('로고는 크림 글자와 그림자, 반짝이 별 색만 쓴다', () => {
  const g = logo();
  assert.deepEqual([g[0].length, g.length], [49, 34]);
  const sparkColors = new Set(spark(5).flat());
  for (const c of g.flat())
    assert.ok(
      c === null || c === CREAM || c === SHADOW || sparkColors.has(c),
      `${c}: 로고에 없는 색`,
    );
});

test('i 위에는 반짝이 별이 있고 글자 속 구멍에는 그림자가 들지 않는다', () => {
  const g = logo();
  const rowColors = (y: number) => new Set(g[y].filter((c) => c !== null));
  // 맨 윗줄에는 별만 있다
  assert.ok([...rowColors(0)].every((c) => c !== CREAM && c !== SHADOW));
  assert.ok(rowColors(0).size > 0);
  // 「Starlit」의 a(가로 17~24칸) 속 구멍은 비어 있다
  for (let y = 9; y <= 12; y++)
    for (const x of [20, 21]) assert.equal(g[y][x], null, `(${x}, ${y})`);
  // S 아래 바깥에는 그림자가 있다
  assert.equal(g[15][4], SHADOW);
});
