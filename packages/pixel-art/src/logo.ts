// 앱 이름 로고: 「Starlit」 위, 「Days」를 오른쪽으로 엇갈려 아래에 둔 통통한 크림 글자. i의 점 자리에 반짝이 별을 얹는다
import { blank, place, spark, type Grid } from './pixel-art.ts';

const CREAM = '#fff4dc';
// 글자 아래로 한 칸 내린 그림자(앱 캐릭터 상자와 같은 연보라)
const SHADOW = '#7a70c2';

// 획 3칸. 대문자는 11줄(0~10), 소문자는 8줄(3~10), y는 12줄까지 내려간다. [첫 줄, 칸]
const GLYPHS = {
  S: [
    0,
    [
      '..#####..',
      '.#######.',
      '###...###',
      '###......',
      '####.....',
      '.#######.',
      '.....####',
      '......###',
      '###...###',
      '.#######.',
      '..#####..',
    ],
  ],
  t: [
    1,
    [
      '.###..',
      '.###..',
      '######',
      '######',
      '.###..',
      '.###..',
      '.###..',
      '.###..',
      '.#####',
      '..####',
    ],
  ],
  a: [
    3,
    [
      '..######',
      '.#######',
      '###..###',
      '###..###',
      '###..###',
      '###..###',
      '.#######',
      '..######',
    ],
  ],
  r: [
    3,
    [
      '###.##.',
      '######.',
      '####...',
      '###....',
      '###....',
      '###....',
      '###....',
      '###....',
    ],
  ],
  l: [
    0,
    [
      '###.',
      '###.',
      '###.',
      '###.',
      '###.',
      '###.',
      '###.',
      '###.',
      '###.',
      '####',
      '.###',
    ],
  ],
  i: [3, ['###', '###', '###', '###', '###', '###', '###', '###']],
  D: [
    0,
    [
      '#######...',
      '########..',
      '###...###.',
      '###....###',
      '###....###',
      '###....###',
      '###....###',
      '###....###',
      '###...###.',
      '########..',
      '#######...',
    ],
  ],
  y: [
    3,
    [
      '###..###',
      '###..###',
      '###..###',
      '###..###',
      '###..###',
      '.#######',
      '..######',
      '.....###',
      '.#######',
      '.######.',
    ],
  ],
  s: [
    3,
    [
      '..#####.',
      '.#######',
      '###.....',
      '.######.',
      '..######',
      '.....###',
      '#######.',
      '.#####..',
    ],
  ],
} satisfies Record<string, [number, string[]]>;
type Letter = keyof typeof GLYPHS;

// 줄마다 [글자, 오른쪽으로 민 칸]. 첫 줄은 i 위 별 자리만큼 내려 둔다
const LINES: [string, number][] = [
  ['Starlit', 0],
  ['Days', 12],
];
const STAR_ROOM = 4,
  LINE_STEP = 16;

export function logo(): Grid {
  const cells: [number, number][] = [];
  const dots: [number, number][] = [];
  let width = 0;
  LINES.forEach(([text, ox], n) => {
    const oy = STAR_ROOM + n * LINE_STEP;
    let x = ox;
    for (const ch of text as Iterable<Letter>) {
      const [y0, rows] = GLYPHS[ch];
      rows.forEach((r, j) =>
        [...r].forEach((c, i) => {
          if (c === '#') cells.push([x + i, oy + y0 + j]);
        }),
      );
      if (ch === 'i') dots.push([x, oy + y0]);
      x += rows[0].length + 1;
    }
    width = Math.max(width, x - 1);
  });
  const height = Math.max(...cells.map(([, y]) => y)) + 2;
  const g = blank(width, height);
  const filled = new Set(cells.map(([x, y]) => `${x},${y}`));
  // 바깥에서 닿는 빈칸에만 그림자를 둬서 a·D 속 구멍은 비워 둔다. 그림 둘레 한 칸까지 돌아 가장자리에 붙은 글자 옆도 바깥으로 본다
  const outside = new Set<string>();
  const stack: [number, number][] = [[-1, -1]];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const k = `${x},${y}`;
    if (x < -1 || y < -1 || x > width || y > height) continue;
    if (outside.has(k) || filled.has(k)) continue;
    outside.add(k);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  for (const [x, y] of cells)
    if (outside.has(`${x},${y + 1}`)) g[y + 1][x] = SHADOW;
  for (const [x, y] of cells) g[y][x] = CREAM;
  // 반짝이 별(5칸)의 가운데를 i 획(3칸) 가운데에 맞춘다
  for (const [x, y] of dots) place(g, spark(5), x - 1, y - 7);
  return g;
}
