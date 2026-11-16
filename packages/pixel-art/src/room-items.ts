// 앱 내 방의 키울 물건(화분·액자·책장·운동화·편지함) 5단계 그림과 끝낸 날 수로 단계를 정하는 기준
import { layer, sprite, type Grid } from './pixel-art.ts';
import type { RoomItemKind } from './room.ts';

export const ROOM_ITEM_KINDS = [
  'pot',
  'frame',
  'shelf',
  'shoes',
  'mailbox',
] as const satisfies readonly RoomItemKind[];

export const ROOM_ITEM_NAMES: Record<RoomItemKind, string> = {
  pot: '화분',
  frame: '액자',
  shelf: '책장',
  shoes: '운동화',
  mailbox: '편지함',
};

// 단계가 바뀌는 끝낸 날 수. 0단계는 고르자마자 놓이고 30일 뒤에는 마지막 모습에 머문다
export const ITEM_STAGE_DAYS = [0, 1, 7, 14, 30] as const;
export type ItemStage = 0 | 1 | 2 | 3 | 4;

export function itemStage(days: number): ItemStage {
  let stage = 0;
  ITEM_STAGE_DAYS.forEach((d, s) => {
    if (days >= d) stage = s;
  });
  return stage as ItemStage;
}

// 글자 그림을 겹쳐 그리는 도구. 뒤에 얹은 것이 앞에 오고 .은 빈 칸이다
type Art = string[][];
const art = (w: number, h: number): Art =>
  Array.from({ length: h }, () => Array<string>(w).fill('.'));
const put = (a: Art, x: number, y: number, rows: readonly string[]) =>
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c !== '.' && a[y + j]?.[x + i] !== undefined) a[y + j][x + i] = c;
    }),
  );
const draw = (a: Art, pal: Record<string, string>): Grid =>
  sprite(
    a[0].length,
    a.length,
    [
      layer(
        0,
        a.map((r) => r.join('')),
      ),
    ],
    pal,
  );
// 3×3 반짝임
const TWINKLE = ['.X.', 'XXX', '.X.'];

// ── 화분 13×20: 흙만 든 화분 → 떡잎 → 잎 넷 → 봉오리 → 꽃 ──
const POT_ROWS = [
  '..sssssss..',
  '.RRRRRRRRR.',
  '.rrrrrrrrr.',
  '..HTTTTTd..',
  '..HTTTTTd..',
  '...HTTTd...',
  '...ddddd...',
];
const LEAVES = ['.ll..e.....', '.lLL.e..ll.', '..LLLeLLLl.', '.....eLL...'];
// 단계마다 [위 y, 줄]
const PLANTS: readonly (readonly [number, readonly string[]])[] = [
  [0, []],
  [8, ['...lL.Ll...', '....lel....', '.....e.....', '.....e.....']],
  [4, ['.....l.....', '....lLl....', '.....e.....', ...LEAVES, '.....e.....']],
  [
    1,
    [
      '.....p.....',
      '....pPp....',
      '....pPp....',
      '....lel....',
      '.....e.....',
      ...LEAVES,
      '..ll.e.....',
      '...LLe.....',
    ],
  ],
  [
    1,
    [
      '...pp.pp...',
      '..pPPpPPp..',
      '..pPPyPPp..',
      '...pyYyp...',
      '..pPPyPPp..',
      '..pPPpPPp..',
      '...pplpp...',
      '.ll..e..ll.',
      '.lLL.e.LLl.',
      '..LLLeLLL..',
      '.....e.....',
    ],
  ],
];
const POT_PAL = {
  s: '#6b4a3f',
  R: '#f2b08a',
  r: '#d98a66',
  T: '#e39a74',
  H: '#f2b08a',
  d: '#b96c4c',
  e: '#4f9e77',
  l: '#8fdcae',
  L: '#5fb489',
  p: '#f27fa3',
  P: '#ffb3c7',
  y: '#ffc65c',
  Y: '#fff1b0',
};
function pot(stage: ItemStage): Grid {
  const a = art(13, 20);
  const [y, rows] = PLANTS[stage];
  put(a, 1, y, rows);
  put(a, 1, 12, POT_ROWS);
  return draw(a, POT_PAL);
}

// ── 액자 16×20: 못에 건 나무 액자. 언덕 풍경에 해 → 구름 → 꽃 → 작은 집이 하나씩 더해지고 금빛 테두리가 된다 ──
const LANDSCAPE = [
  'SSSSSSSSSS',
  'SSSSSSSSSS',
  'SSSSSSSSSS',
  'ssssssssss',
  'ssssssssss',
  'ssssssssss',
  'sssssssbbb',
  'sbbbssbbbb',
  'bbbbbbbbgg',
  'gggbbbgggg',
  'gggggggggg',
];
const WOOD_FRAME = { V: '#f0cf9f', W: '#ddb07a', f: '#b98652' };
const GOLD_FRAME = { V: '#ffe08a', W: '#f2c45a', f: '#d39633' };
const FRAME_PAL = {
  S: '#a9dcff',
  s: '#cdeeff',
  b: '#a8e0b5',
  g: '#7cc995',
  u: '#ffd96e',
  U: '#fff1b0',
  c: '#ffffff',
  p: '#f48fb1',
  y: '#ffd36e',
  R: '#e8646f',
  h: '#fff6e4',
  d: '#a4744f',
};
function frame(stage: ItemStage): Grid {
  const pic: Art = LANDSCAPE.map((r) => [...r]);
  if (stage >= 1) put(pic, 6, 0, ['..u.', '.uUu', '..u.']); // 해
  if (stage >= 2) put(pic, 0, 1, ['.cc..', 'cccc.']); // 구름
  if (stage >= 3) put(pic, 0, 9, ['.p..y..p..', '...p....y.']); // 꽃
  if (stage === 4) put(pic, 5, 4, ['.RR.', 'RRRR', 'hhhh', 'hdhh']); // 언덕 위 집
  const a = art(16, 20);
  put(a, 1, 4, [
    'VVVVVVVVVVVVVV',
    'VWWWWWWWWWWWWf',
    ...pic.map((r) => `VW${r.join('')}Wf`),
    'VWWWWWWWWWWWWf',
    'ffffffffffffff',
  ]);
  const g = draw(a, {
    ...FRAME_PAL,
    ...(stage === 4 ? GOLD_FRAME : WOOD_FRAME),
  });
  // 못과 거는 줄은 윤곽선 없이 가는 선으로 얹는다
  g[1][7] = g[1][8] = '#6d6487';
  for (const [x, y] of [
    [6, 2],
    [9, 2],
    [4, 3],
    [5, 3],
    [10, 3],
    [11, 3],
  ])
    g[y][x] = '#8d84a6';
  if (stage === 4)
    for (const [x, y] of [
      [13, 3],
      [0, 17],
    ])
      TWINKLE.forEach((row, j) =>
        [...row].forEach((c, i) => {
          if (c === 'X') g[y + j][x + i] = '#fff7cf';
        }),
      );
  return g;
}

// ── 책장 28×27: 낮은 두 칸 책장. 책이 늘어 두 칸이 차고 마지막에 위에 트로피가 올라간다 ──
// 책 색 [밝은 쪽, 그늘 쪽]. 칸 데이터에서는 밝은 쪽이 숫자, 그늘 쪽이 같은 순서의 대문자다
const BOOK_COLORS = [
  ['#f48fb1', '#d9718f'],
  ['#7ec4f0', '#5a9fd0'],
  ['#ffd36e', '#e0ae47'],
  ['#b9a4f2', '#9682d4'],
  ['#8fdcae', '#62b98a'],
  ['#fff1d6', '#e0caa6'],
] as const;
const SHADE = 'ABCDEF';
// [칸(0 위, 1 아래), x, 폭, 높이, 색]
type Book = readonly [number, number, number, number, number];
const UPPER: readonly Book[] = [
  [0, 3, 2, 5, 0],
  [0, 5, 2, 6, 1],
  [0, 7, 1, 5, 2],
  [0, 8, 2, 6, 3],
  [0, 10, 2, 4, 4],
  [0, 12, 2, 6, 5],
  [0, 14, 1, 5, 0],
  [0, 15, 2, 5, 2],
  [0, 17, 2, 6, 1],
  [0, 19, 2, 4, 3],
];
const LOWER: readonly Book[] = [
  [1, 3, 2, 4, 4],
  [1, 5, 1, 5, 3],
  [1, 6, 2, 5, 0],
  [1, 8, 2, 4, 2],
  [1, 10, 2, 5, 1],
  [1, 12, 1, 4, 5],
  [1, 13, 2, 5, 4],
  [1, 15, 2, 4, 0],
  [1, 17, 2, 5, 3],
  [1, 19, 2, 5, 2],
];
const SHELF_BOOKS: readonly (readonly Book[])[] = [
  [],
  UPPER.slice(0, 3),
  UPPER,
  [...UPPER, ...LOWER.slice(0, 5)],
  [...UPPER, ...LOWER],
];
const SHELF_PAL: Record<string, string> = {
  V: '#f0cf9f',
  W: '#ddb07a',
  w: '#b98652',
  b: '#9a6b4c',
  k: '#7f5640',
  g: '#ffc65c',
  G: '#e0a33a',
  Y: '#fff7cf',
};
BOOK_COLORS.forEach(([light, dark], i) => {
  SHELF_PAL[String(i)] = light;
  SHELF_PAL[SHADE[i]] = dark;
});
function shelf(stage: ItemStage): Grid {
  const a = art(28, 27);
  const back = 'VW' + 'b'.repeat(22) + 'Ww';
  // 칸 맨 윗줄은 위 판자의 그늘
  const shadow = 'VW' + 'k'.repeat(22) + 'Ww';
  put(a, 1, 8, [
    'V'.repeat(26),
    'W'.repeat(26),
    shadow,
    ...Array<string>(6).fill(back),
    'W'.repeat(26),
    shadow,
    ...Array<string>(5).fill(back),
    'W'.repeat(26),
    'ww' + '.'.repeat(22) + 'ww',
  ]);
  for (const [n, x, w, h, c] of SHELF_BOOKS[stage]) {
    const bottom = n === 0 ? 16 : 23;
    const row = w === 2 ? String(c) + SHADE[c] : String(c);
    put(a, x, bottom - h + 1, Array<string>(h).fill(row));
  }
  // 윗칸 끝에 기댄 책
  if (stage >= 2) put(a, 21, 12, ['..5', '.5F', '5F.', '5F.', 'F..']);
  if (stage === 4)
    put(a, 18, 1, [
      'G.ggg.G',
      'GgggYgG',
      '.ggggg.',
      '..ggg..',
      '...g...',
      '..ggg..',
      '.kkkkk.',
    ]);
  return draw(a, SHELF_PAL);
}

// ── 운동화 28×10: 현관 매트 위. 신발 상자 → 한 켤레 → 두 켤레 → 세 켤레 → 세 켤레가 반짝인다 ──
// 한 짝(발끝이 오른쪽). o는 발목 구멍, l은 끈. 뒤짝은 두 칸 오른쪽, 한 칸 위에 그늘 색으로 놓는다
const SHOE = ['AA.....', 'AoAl...', 'AAAAl..', 'AAAAAAA', 'ggggggg'];
// 켤레마다 [몸, 뒤짝, 발목 구멍, 끈, 밑창]
const PAIRS = [
  ['#f7f4ff', '#d9d3ea', '#8d84a6', '#6fb7ef', '#b8b0c8'],
  ['#86cbbf', '#62ad9f', '#3f7f76', '#f7f4ff', '#f7f4ff'],
  ['#f6a6c1', '#de89a6', '#a85273', '#f7f4ff', '#f7f4ff'],
] as const;
const PAIR_COUNT = [0, 1, 2, 3, 3];
function shoes(stage: ItemStage): Grid {
  const a = art(28, 10);
  const pal: Record<string, string> = {
    L: '#e2b483',
    l: '#c48c5c',
    k: '#d9a877',
    w: '#fff6e4',
    X: '#fff7cf',
  };
  if (stage === 0) {
    // 뚜껑 덮인 신발 상자
    put(a, 9, 2, [
      'LLLLLLLLLL',
      'llllllllll',
      'kkkkkkkkkk',
      'kkkkwwwkkk',
      'kkkkkkkkkk',
      'kkkkkkkkkk',
    ]);
    return draw(a, pal);
  }
  PAIRS.slice(0, PAIR_COUNT[stage]).forEach(
    ([body, back, hole, lace, sole], i) => {
      // 켤레마다 다른 글자로 칠해 색을 나눈다
      const [B, b, o, s, g] = [
        'BCD'[i],
        'bcd'[i],
        'opq'[i],
        'stu'[i],
        'EFG'[i],
      ];
      Object.assign(pal, {
        [B]: body,
        [b]: back,
        [o]: hole,
        [s]: lace,
        [g]: sole,
      });
      const x = 1 + i * 9;
      const paint = (front: boolean) =>
        SHOE.map((r) =>
          r
            .replace(/A/g, front ? B : b)
            .replace(/o/g, o)
            .replace(/l/g, front ? s : b)
            .replace(/g/g, g),
        );
      put(a, x + 2, 3, paint(false));
      put(a, x, 4, paint(true));
    },
  );
  if (stage === 4) for (const x of [6, 15, 24]) put(a, x, 0, TWINKLE);
  return draw(a, pal);
}

// ── 편지함 14×22: 앞에 봉투 그림이 있는 네모난 벽 편지함. 가로 봉투가 한 통씩 늘어 세 통이 되고 위에 하트가 뜬다 ──
// 봉투 앞면 5×5: 위 모서리에서 가운데로 내려오는 덮개 선(E). 아랫부분은 편지함 뒤로 들어간다
const LETTER = ['EeeeE', 'eEeEe', 'eeEee', 'eeeee', 'eeeee'];
// 봉투 [x, y, 색]. 뒤에서 앞 순서다
const MAIL: readonly (readonly (readonly [number, number, number])[])[] = [
  [],
  [[4, 9, 0]],
  [
    [2, 9, 1],
    [7, 9, 0],
  ],
  [
    [1, 9, 1],
    [8, 9, 0],
    [5, 8, 2],
  ],
  [
    [1, 9, 1],
    [8, 9, 0],
    [5, 8, 2],
  ],
];
// 봉투 색 [바탕, 덮개 선]: 크림, 하늘, 분홍(하트 봉인)
const LETTER_COLORS = [
  ['#fffaf0', '#d6b9a0'],
  ['#e3f2ff', '#8fb8e0'],
  ['#ffe6ee', '#e39ab2'],
] as const;
function mailbox(stage: ItemStage): Grid {
  const a = art(14, 22);
  const pal: Record<string, string> = {
    L: '#c94f5a',
    H: '#f59a96',
    M: '#ee7474',
    m: '#c95c63',
    e: '#fff6e4',
    E: '#d2a99f',
    p: '#f2457a',
    X: '#fff7cf',
  };
  MAIL[stage].forEach(([x, y, c], i) => {
    // 봉투마다 다른 글자로 칠해 색을 나눈다
    const [f, d] = [String(i), 'qrs'[i]];
    [pal[f], pal[d]] = LETTER_COLORS[c];
    put(
      a,
      x,
      y,
      LETTER.map((r) => r.replace(/e/g, f).replace(/E/g, d)),
    );
    if (c === 2) put(a, x + 2, y + 2, ['p']); // 하트 봉인
  });
  put(a, 1, 12, [
    'LLLLLLLLLLLL',
    'HMMMMMMMMMMm',
    'HMEeeeeeeEMm',
    'HMeEeeeeEeMm',
    'HMeeEeeEeeMm',
    'HMeeeEEeeeMm',
    'HMeeeeeeeeMm',
    'HMMMMMMMMMMm',
    'mmmmmmmmmmmm',
  ]);
  // 가운데 분홍 봉투 위에 한 칸 띄워 뜨는 하트(5×4)
  if (stage === 4) put(a, 5, 1, ['pp.pp', 'pwppp', '.ppp.', '..p..']);
  return draw(a, { ...pal, w: '#ffffff' });
}

// kind 물건의 stage단계 그림. 크기는 방 배치의 그 종류 칸과 같다
export function roomItem(kind: RoomItemKind, stage: ItemStage): Grid {
  switch (kind) {
    case 'pot':
      return pot(stage);
    case 'frame':
      return frame(stage);
    case 'shelf':
      return shelf(stage);
    case 'shoes':
      return shoes(stage);
    case 'mailbox':
      return mailbox(stage);
  }
}
