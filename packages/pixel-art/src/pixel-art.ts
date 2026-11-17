// 도트 그림의 칸 그리기 도구와 사람·방·펫·유리병·화분·창문·건물의 칸 데이터를 모은 모듈
export const INK = '#2b2137';

// 칸 하나의 색(#rrggbb 또는 #rrggbbaa). 빈 칸은 null이다
export type Cell = string | null;
// 도트 그림. 줄(y)마다 칸(x)을 둔다
export type Grid = Cell[][];
// 칸 데이터의 글자를 색으로 바꾸는 표
export type Palette = Record<string, string>;
// 그림의 y줄부터 얹는 칸 데이터. 한 글자가 한 칸이고 .과 공백은 빈 칸이다
export interface Layer {
  y: number;
  rows: readonly string[];
}

// ── 도트 엔진: 글자 줄을 칸으로 바꾸고, 겉에 1칸 윤곽선을 두른다 ─────────
export const layer = (y: number, rows: readonly string[]): Layer => ({
  y,
  rows,
});
export function sprite(
  w: number,
  h: number,
  layers: readonly Layer[],
  pal: Palette,
  outline: string | null = INK,
): Grid {
  const g: Grid = Array.from({ length: h }, () => Array<Cell>(w).fill(null));
  for (const { y, rows } of layers)
    rows.forEach((row, i) =>
      [...row].forEach((c, x) => {
        if (c !== '.' && c !== ' ' && y + i < h && x < w)
          g[y + i][x] = pal[c] ?? '#f0f';
      }),
    );
  if (!outline) return g;
  const out = g.map((r) => [...r]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (g[y][x]) continue;
      if (
        [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ].some(([dx, dy]) => g[y + dy]?.[x + dx])
      )
        out[y][x] = outline;
    }
  return out;
}
export const place = (dst: Grid, src: Grid, ox: number, oy: number) =>
  src.forEach((r, y) =>
    r.forEach((c, x) => {
      if (c && dst[oy + y]?.[ox + x] !== undefined) dst[oy + y][ox + x] = c;
    }),
  );
export const blank = (w: number, h: number): Grid =>
  Array.from({ length: h }, () => Array<Cell>(w).fill(null));
// 같은 색이 이어지는 칸은 한 사각형으로 묶어 파일을 줄인다
export const rects = (g: Grid) =>
  g
    .map((r, y) => {
      let s = '';
      for (let x = 0; x < r.length;) {
        if (!r[x]) {
          x++;
          continue;
        }
        let e = x;
        while (r[e + 1] === r[x]) e++;
        s += `<rect x="${x}" y="${y}" width="${e - x + 1}" height="1.02" fill="${r[x]}"/>`;
        x = e + 1;
      }
      return s;
    })
    .join('');
export const pixelSvg = (g: Grid, attrs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g[0].length} ${g.length}" shape-rendering="crispEdges" ${attrs}>${rects(g)}</svg>`;

// ── 도트 사람: 머리·얼굴·윗옷·아랫옷·머리카락을 칸 그대로 갈아 끼운다 ─────
const HEAD = layer(5, [
  '........ssssssss',
  '......ssssssssssss',
  '.....ssssssssssssss',
  '.....ssssssssssssss',
  '.....ssssssssssssss',
  '....ssssssssssssssss',
  '....ssssssssssssssss',
  '.....ssssssssssssss',
  '.....ssssssssssssss',
  '......ssssssssssss',
  '.......SSSSSSSSSS',
  '..........SSSS',
]);
const FACES = {
  default: layer(10, [
    '........wr....wr',
    '........rr....rr',
    '......bb........bb',
    '...........mm',
  ]),
  happy: layer(10, [
    '........r......r',
    '.......r.r....r.r',
    '......bb........bb',
    '..........mMMm',
  ]),
  calm: layer(10, [
    '.......r.r....r.r',
    '........r......r',
    '......bb........bb',
    '...........mm',
  ]),
  // 눈을 감은 한 장. 기본 눈의 아랫줄만 남긴다(내 방에서 깜빡일 때)
  blink: layer(11, ['........rr....rr', '......bb........bb', '...........mm']),
};
// 남자 몸은 윗옷 7줄(17~23), 아랫옷 6줄(24~29), 폭 14칸이다
// 여자 몸은 2줄 짧고 2칸 좁다. 윗옷 6줄(19~24), 아랫옷 5줄(25~29), 폭 12칸이고 머리와 얼굴을 2줄 내린다
// 여자 속눈썹: 눈 위 한 줄과 바깥쪽 끝 한 칸. 표정마다 눈 모양을 따라간다
const LASHES = {
  default: layer(9, ['........rr....rr', '.......r........r']),
  // 웃는 눈(^)은 바깥 속눈썹이 아랫줄 바로 옆에 붙어 눈이 넓어 보여서 그리지 않는다
  happy: layer(11, []),
  calm: layer(10, ['......r..........r']),
  blink: layer(11, ['.......r........r']),
};
const TOPS = {
  hoodie: layer(17, [
    '.......TTTTTTTTTT',
    '......tTTTtTTtTTTt',
    '.....ttTTTtTTtTTTtt',
    '.....ttTTTTyyTTTTtt',
    '.....ttTTTTTTTTTTtt',
    '.....ssTTTTTTTTTTss',
    '.......tttttttttt',
  ]),
  tee: layer(17, [
    '.......TTTTTTTTTT',
    '......TTTTTTTTTTTT',
    '.....tTTTTTyyTTTTTt',
    '.....sstTTTTTTTTtss',
    '.....ssTTTTTTTTTTss',
    '.....ssTTTTTTTTTTss',
    '.......tttttttttt',
  ]),
  shirt: layer(17, [
    '.......TTTtyytTTT',
    '......tTTTTttTTTTt',
    '.....ttTTTTttTTTTtt',
    '.....ttTTTTyyTTTTtt',
    '.....ttTTTTttTTTTtt',
    '.....ssTTTTyyTTTTss',
    '.......tttttttttt',
  ]),
  sweat: layer(17, [
    '.......ttTTTTTTtt',
    '......tTTTTTTTTTTt',
    '.....ttTTTTTTTTTTtt',
    '.....ttyyyyyyyyyytt',
    '.....ttTTTTTTTTTTtt',
    '.....ssTTTTTTTTTTss',
    '.......tttttttttt',
  ]),
  jacket: layer(17, [
    '.......TTTyyyyTTT',
    '......tTTTyyyyTTTt',
    '.....ttTTTyyyyTTTtt',
    '.....ttTTTyyyyTTTtt',
    '.....ttTTTyyyyTTTtt',
    '.....ssTTTyyyyTTTss',
    '.......tttyyyyttt',
  ]),
  padding: layer(17, [
    '.......ttTTTTTTtt',
    '.....TTTTTTTTTTTTTT',
    '....tttttttttttttttt',
    '....TTTTTTTTTTTTTTTT',
    '....tttttttttttttttt',
    '....ssTTTTTTTTTTTTss',
    '......tttttttttttt',
  ]),
  polo: layer(17, [
    '.......yyyTTTTyyy',
    '......TTyyTttTyyTT',
    '.....ttTTTTyyTTTTtt',
    '.....sstTTTyyTTTtss',
    '.....ssTTTTTTTTTTss',
    '.....ssTTTTTTTTTTss',
    '.......tttttttttt',
  ]),
  knit: layer(19, [
    '........tTTTTTTt',
    '.......tTtTTTTtTt',
    '......ttTtTTTTtTtt',
    '......ttTtTTTTtTtt',
    '......ssTtTTTTtTss',
    '........tttttttt',
  ]),
  blouse: layer(19, [
    '........yyTTTTyy',
    '.......TTyTTTTyTT',
    '......tTTTTTTTTTTt',
    '......ttTTTTTTTTtt',
    '......ssTTTyyTTTss',
    '........tttttttt',
  ]),
  teeF: layer(19, [
    '........TTTTTTTT',
    '.......TTTTTTTTTT',
    '......tTTTTyyTTTTt',
    '......sstTTTTTTtss',
    '......ssTTTTTTTTss',
    '........tttttttt',
  ]),
  hoodieF: layer(19, [
    '........TTTTTTTT',
    '.......tTTtTTtTTt',
    '......ttTTTyyTTTtt',
    '......ttTttttttTtt',
    '......ssTtTTTTtTss',
    '........tttttttt',
  ]),
  cardigan: layer(19, [
    '........TTyyyyTT',
    '.......TTTyyyyTTT',
    '......tTTTyyyyTTTt',
    '......tTTTyyyyTTTt',
    '......ssTTyyyyTTss',
    '........TTyyyyTT',
  ]),
  sailor: layer(19, [
    '........yyyyyyyy',
    '.......yyyTTTTyyy',
    '......tTTTTyyTTTTt',
    '......ssTTTTTTTTss',
    '......ssTTTTTTTTss',
    '........tttttttt',
  ]),
  overall: layer(19, [
    '........TTPTTPTT',
    '.......TTTPTTPTTT',
    '......tTTPPPPPPTTt',
    '......ssTPPPPPPTss',
    '......ssPPPPPPPPss',
    '........PPPPPPPP',
  ]),
};
const BOTTOMS = {
  pants: layer(24, [
    '........PPPPPPPP',
    '........PPPpPPPP',
    '........PPP..PPP',
    '........PPP..PPP',
  ]),
  shorts: layer(24, [
    '........PPPPPPPP',
    '........PPPpPPPP',
    '........ss....ss',
    '........ss....ss',
  ]),
  cargo: layer(24, [
    '........PPPPPPPP',
    '.......yyPPpPPPyy',
    '.......ppPP..PPpp',
    '........PPP..PPP',
  ]),
  jogger: layer(24, [
    '........PPPPPPPP',
    '........yPPpPPPy',
    '........yPP..PPy',
    '.........yy..yy',
  ]),
  skirt: layer(25, [
    '........PPPPPPPP',
    '.......PpPPppPPpP',
    '.........ss..ss',
  ]),
  shortsF: layer(25, [
    '........PPPPPPPP',
    '.........ss..ss',
    '.........ss..ss',
  ]),
  pantsF: layer(25, [
    '........PPPPPPPP',
    '........PPP..PPP',
    '.......PPPP..PPPP',
  ]),
  longSkirt: layer(25, [
    '........PPPPPPPP',
    '........PPPpPPPP',
    '.......PPPPpPPPPP',
    '.......PPPPpPPPPP',
  ]),
};
// 신발은 하의와 따로 그려 하의 위에 얹는다. 긴 치마는 천이 신발 윗줄까지 내려와 덮는다(SKIRTS).
// 구두의 w는 반짝이는 칸이다
const SHOES = {
  m: {
    sneakers: layer(28, ['.......FFFF..FFFF', '.......ffff..ffff']),
    loafers: layer(28, ['.......FwFF..FFwF', '.......ffff..ffff']),
    slippers: layer(28, ['.......FFFF..FFFF', '.......ssss..ssss']),
  },
  f: {
    sneakers: layer(28, ['........FFF..FFF', '........fff..fff']),
    loafers: layer(28, ['........FwF..FwF', '........fff..fff']),
    slippers: layer(28, ['........FFF..FFF', '........sss..sss']),
  },
} satisfies Record<'m' | 'f', Record<string, Layer>>;
const SKIRTS: readonly string[] = ['skirt', 'longSkirt'];
// 신발 칸 중 치마 천(빈칸과 피부가 아닌 칸) 아래에 들어가는 칸을 지운다
const underSkirt = (shoes: Layer, skirt: Layer): Layer => ({
  y: shoes.y,
  rows: shoes.rows.map((row, i) => {
    const cloth = skirt.rows[shoes.y + i - skirt.y] ?? '';
    return [...row]
      .map((c, x) =>
        cloth[x] && cloth[x] !== '.' && cloth[x] !== 's' ? '.' : c,
      )
      .join('');
  }),
});
const LONG_BACK = layer(5, [
  '....hhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '...hhhh.hhhhhhhh.hhhh',
  '...hh..............hh',
]);
const CROWN = ['........hhhhhhhh', '......hhHHHhhhhhhh', '.....hHHHhhhhhHHhhh'];
const AFRO = [
  '.......hhhh..hhhh',
  '.....hhhhhhhhhhhhhh',
  '....hhhhhhHHhhhhhhhh',
  '..hhhhHHhhhhhhHHhhhhhh',
  '...hhhhhhhhhhhhhhhhhh',
  '..hhhhhhhhhhhhhhhhhhhh',
  '...hhhhHHhhhhhhHHhhhh',
  '..hhhhhhhhhhhhhhhhhhhh',
  '...hhhh.hh.hh.hh.hhhh',
  '....hh............hh',
];
const HAIRS = {
  short: {
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHHhhhhhh',
      '.....hHHHHhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhh.hhhh..hhh.hh',
      '....hh...hh.....h.hh',
      '....h..............h',
    ]),
  },
  long: {
    back: LONG_BACK,
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHhhhhhhh',
      '.....hHHHhhhhhHHhhh',
      '....hhhhhhhh.hhhhhhh',
      '....hhhhhhh...hhhhhh',
      '....hhhhh.......hhhh',
      '....hhh..........hhh',
      '....hh............hh',
      '....hh............hh',
      '....hh............hh',
      '....hh............hh',
    ]),
  },
  curly: {
    front: layer(1, [
      '.........hhh.hhh',
      '......hhhhHHhhhhhhh',
      '....hhhhHHhhhhhhHHhhh',
      '...hhhhhhhhhhhhhhhhhhh',
      '...hhHHhhhhhhhhhHHhhhh',
      '...hhhhhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhhh',
      '....hhh.hh.hh.hh.hhhh',
      '....h..............h',
    ]),
  },
  sidepart: {
    front: layer(2, [
      '........hhhhhhhh',
      '......hhhhHHHHhhhh',
      '.....hhhhHHHHhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhh..hhhh',
      '....hhhhhhh......hhh',
      '....hhhh..........hh',
      '....h..............h',
    ]),
  },
  crop: {
    front: layer(2, [
      '.........h.hh.h',
      '.......hhhhhhhhhh',
      '.....hHHHhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhh.hhhhhh.hhhh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  bob: {
    back: layer(5, [
      '....hhhhhhhhhhhhhhhh',
      ...Array(11).fill('...hhhhhhhhhhhhhhhhhh'),
      '....hhhhhhhhhhhhhhhh',
    ]),
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHhhhhhhh',
      '.....hHHHhhhhhHHhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhh.hhhh.hhhhh',
      ...Array(7).fill('....hh............hh'),
      '....hhh..........hhh',
    ]),
  },
  ponytail: {
    back: layer(4, [
      '..................yy',
      '..................hhhh',
      '...................hhh',
      '...................hhh',
      ...Array(6).fill('....................hh'),
      '...................hhh',
      '...................hh',
    ]),
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHHhhhhhh',
      '.....hHHHHhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhh.hhhhh.hhhh',
      '....hhh..........hhh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  bun: {
    front: layer(1, [
      '..........hhhh',
      '..........hHHh',
      '.......hhhhhhhhhh',
      '.....hHHHhhhhhHHhhh',
      ...Array(3).fill('....hhhhhhhhhhhhhhhh'),
      '....hhhhhh....hhhhhh',
      '....hhh..........hhh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  mash: {
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHHhhhhhh',
      '.....hHHHHhhhhhhhhh',
      ...Array(5).fill('....hhhhhhhhhhhhhhhh'),
      '....hh............hh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  wave: {
    front: layer(1, [
      '........hhh..hhh',
      '......hhhhhHHhhhhh',
      '.....hhHHhhhhhhhhhh',
      '....hhhhhhhhhhHHhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhh.hhh.hhh.hhhh',
      '....hh..h...h.....hh',
      '....h..............h',
    ]),
  },
  slick: {
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHHHHhhhh',
      '.....hhHHHHHHhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhh.....hhhhhh',
      '....hhh..........hhh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  twintail: {
    back: layer(5, [
      '...yy..............yy',
      '..hhh..............hhh',
      '.hhhh..............hhhh',
      ...Array(6).fill('.hhh................hhh'),
      '..hh................hh',
      '..h..................h',
    ]),
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHhhhhhhh',
      '.....hHHHhhhhhHHhhh',
      ...Array(4).fill('....hhhhhhhhhhhhhhhh'),
      '....hhhhh.hhhh.hhhhh',
      '....h..............h',
    ]),
  },
  wavy: {
    back: layer(5, [
      '....hhhhhhhhhhhhhhhh',
      ...[0, 1, 2].flatMap(() => [
        ...Array(2).fill('...hhhhhhhhhhhhhhhhhh'),
        ...Array(2).fill('..hhhhhhhhhhhhhhhhhhhh'),
      ]),
      ...Array(2).fill('...hhhhhhhhhhhhhhhhhh'),
      '...hhhh.hhhhhhhh.hhhh',
      '...hh..............hh',
    ]),
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHhhhhhhh',
      '.....hHHHhhhhhHHhhh',
      '....hhhhhhhh.hhhhhhh',
      '....hhhhhhh...hhhhhh',
      '....hhhhh.......hhhh',
      '....hhh..........hhh',
      ...Array(4).fill('....hh............hh'),
    ]),
  },
  braid: {
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHHhhhhhh',
      '.....hHHHHhhhhhhhhh',
      ...Array(3).fill('....hhhhhhhhhhhhhhhh'),
      '....hhhhhhh......hhh',
      '....hhhh..........hh',
      '....hhh............h',
      '...hhhh............h',
      '...hHh',
      '...Hhh',
      '...hHh',
      '...Hhh',
      '....hHh',
      '....Hhh',
      '....hHh',
      '.....yy',
      '.....hh',
    ]),
  },
  undercut: {
    front: layer(2, [
      '.......hhhhhhhhhh',
      '.....hhhhhhhhhhhhhh',
      '....hhhhHHHHhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....HHhhhhhhhhhhhhHH',
      '....HHhhhhhh.hhhhhHH',
      '....HH..hhh.......HH',
      '....H..............H',
    ]),
  },
  longM: {
    back: layer(6, [
      ...Array(11).fill('...hhhhhhhhhhhhhhhhhh'),
      '...hhh............hhh',
    ]),
    front: layer(2, [
      ...CROWN,
      '....hhhhhhh..hhhhhhh',
      '....hhhhhh....hhhhhh',
      '....hhhhh......hhhhh',
      '....hhhh........hhhh',
      '....hhh..........hhh',
      ...Array(5).fill('....hh............hh'),
    ]),
  },
  buzz: {
    front: layer(3, [
      '.......HHHHHHHHHH',
      '.....HHHHHHHHHHHHHH',
      '....HHHHHHHHHHHHHHHH',
      '....HHHHHHHHHHHHHHHH',
      '....HHH..........HHH',
      '....HH............HH',
    ]),
  },
  afro: { front: layer(1, AFRO) },
  // 위로 묶은 머리에 뒤로 묶은 꽁지(머리끈 y)가 오른쪽으로 보인다
  manbun: {
    back: layer(5, [
      '....................yy',
      '....................hhh',
      '.....................hh',
      '.....................hh',
      '....................hh',
    ]),
    front: layer(1, [
      '..........hhhh',
      '.......hhhhhhhhhh',
      '.....hHHHhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhh....hhhhhhh',
      '....hhh..........hhh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  hime: {
    back: LONG_BACK,
    front: layer(2, [
      ...CROWN,
      ...Array(5).fill('....hhhhhhhhhhhhhhhh'),
      ...Array(7).fill('....hh............hh'),
    ]),
  },
  sidebang: {
    back: LONG_BACK,
    front: layer(2, [
      ...CROWN,
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhhhhhhh',
      '....hhhhhhhhhhh..hhh',
      '....hhhhhhhh.....hhh',
      '....hhhhh.........hh',
      ...Array(5).fill('....hh............hh'),
    ]),
  },
  spacebuns: {
    front: layer(0, [
      '.....hh..........hh',
      '....hHHh........hHHh',
      '....hhhh........hhhh',
      '.......hhhhhhhhhh',
      '.....hhHHHhhhhhhhhh',
      ...Array(3).fill('....hhhhhhhhhhhhhhhh'),
      '....hhhhh.hhhh.hhhhh',
      '....hhh..........hhh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
  shortwave: {
    back: layer(6, [
      '...hhhhhhhhhhhhhhhhhh',
      '..hhhhhhhhhhhhhhhhhhhh',
      '..hhhhhhhhhhhhhhhhhhhh',
      '...hhhhhhhhhhhhhhhhhh',
      '...hhhhhhhhhhhhhhhhhh',
      '..hhhhhhhhhhhhhhhhhhhh',
      '..hhhhhhhhhhhhhhhhhhhh',
      '...hhhhhhhhhhhhhhhhhh',
      '...hhhhhhhhhhhhhhhhhh',
      '...hhhh..........hhhh',
    ]),
    front: layer(2, [
      ...CROWN,
      '....hhhhhhhh.hhhhhhh',
      '....hhhhhhh...hhhhhh',
      '....hhhhh.......hhhh',
      '....hhh..........hhh',
      ...Array(4).fill('....hh............hh'),
    ]),
  },
  halfup: {
    back: LONG_BACK,
    front: layer(1, [
      '.........yy..yy',
      '........hhyyyyhh',
      '......hhHHHhhhhhhh',
      '.....hHHHhhhhhHHhhh',
      ...Array(3).fill('....hhhhhhhhhhhhhhhh'),
      '....hhhhh......hhhhh',
      '....hhh..........hhh',
      ...Array(5).fill('....hh............hh'),
    ]),
  },
  afroF: {
    front: layer(1, [
      ...AFRO.slice(0, 2),
      '....hhhhhhHHhhhhyyhh',
      '..hhhhHHhhhhhhhyyyyhhh',
      '...hhhhhhhhhhhhhyyhhh',
      ...AFRO.slice(5),
    ]),
  },
  pixie: {
    front: layer(2, [
      '........hhhhhhhh',
      '......hhHHHHhhhhhh',
      '.....hHHHHhhhhhhhhh',
      ...Array(2).fill('....hhhhhhhhhhhhhhhh'),
      '....hhhhhhhhhhh.hhhh',
      '....hhhhhhhh.....hhh',
      '....hhhhh.........hh',
      '....hh............hh',
      '....h..............h',
    ]),
  },
};
export type Sex = 'm' | 'f';
export type HairName = keyof typeof HAIRS;
export type TopName = keyof typeof TOPS;
export type BottomName = keyof typeof BOTTOMS;
export type ShoesName = keyof typeof SHOES.m;
export type Expression = keyof typeof FACES;
// 사람 한 명의 모습. pal은 칸 데이터의 글자를 색으로 바꾼다
export interface Look {
  name: string;
  sex: Sex;
  hair: HairName;
  top: TopName;
  bottom: BottomName;
  // 없으면 운동화다
  shoes?: ShoesName;
  pet: PetKind;
  pal: Palette;
}
interface Hair {
  back?: Layer;
  front: Layer;
}
export const LOOKS = {
  look1: {
    name: '남자 1',
    sex: 'm',
    hair: 'short',
    top: 'hoodie',
    bottom: 'pants',
    pet: 'cat',
    pal: {
      s: '#ffdcc2',
      S: '#f2b999',
      h: '#3a2a45',
      H: '#5c4670',
      T: '#fff1d6',
      t: '#e6cfa8',
      y: '#ffc65c',
      P: '#4f4695',
      p: '#3b3478',
      F: '#f7f4ff',
      f: '#c9c3e0',
    },
  },
  look2: {
    name: '여자 1',
    sex: 'f',
    hair: 'long',
    top: 'knit',
    bottom: 'skirt',
    pet: 'dog',
    pal: {
      s: '#f7cda8',
      S: '#e3a980',
      h: '#8a5434',
      H: '#b27a4f',
      T: '#ffd27a',
      t: '#e9ab45',
      y: '#ffc65c',
      P: '#7a5fb0',
      p: '#5d4690',
      F: '#9a6a8c',
      f: '#6f4a66',
    },
  },
  look3: {
    name: '남자 2',
    sex: 'm',
    hair: 'curly',
    top: 'tee',
    bottom: 'shorts',
    pet: 'bear',
    pal: {
      s: '#c88e66',
      S: '#a9714e',
      h: '#2d2129',
      H: '#4f3d4a',
      T: '#8fdcc0',
      t: '#66bd9f',
      y: '#fff6e0',
      P: '#e9d6b3',
      p: '#c9b28d',
      F: '#d9593f',
      f: '#a83f2c',
      b: '#d9805f',
    },
  },
  look4: {
    name: '남자 3',
    sex: 'm',
    hair: 'sidepart',
    top: 'shirt',
    bottom: 'pants',
    pet: 'dog',
    pal: {
      s: '#f7cda8',
      S: '#e3a980',
      h: '#6b4226',
      H: '#8d5f3c',
      T: '#f4f7ff',
      t: '#c4cbe0',
      y: '#8a93b8',
      P: '#3f4a5c',
      p: '#2e3746',
      F: '#7a4a2e',
      f: '#553220',
    },
  },
  look5: {
    name: '남자 4',
    sex: 'm',
    hair: 'crop',
    top: 'sweat',
    bottom: 'pants',
    pet: 'rabbit',
    pal: {
      s: '#e8b58c',
      S: '#cc9470',
      h: '#1f1a24',
      H: '#3b3344',
      T: '#f4a259',
      t: '#d9843f',
      y: '#fff1d6',
      P: '#5b7fb5',
      p: '#446397',
      F: '#f7f4ff',
      f: '#c9c3e0',
      b: '#e8916f',
    },
  },
  look6: {
    name: '여자 2',
    sex: 'f',
    hair: 'bob',
    top: 'blouse',
    bottom: 'skirt',
    pet: 'cat',
    pal: {
      s: '#c88e66',
      S: '#a9714e',
      h: '#2d2129',
      H: '#4f3d4a',
      T: '#ffb3c7',
      t: '#e58aa3',
      y: '#fff6e0',
      P: '#4f4695',
      p: '#3b3478',
      F: '#fff1d6',
      f: '#e6cfa8',
      b: '#d9805f',
    },
  },
  look7: {
    name: '여자 3',
    sex: 'f',
    hair: 'ponytail',
    top: 'teeF',
    bottom: 'shortsF',
    pet: 'rabbit',
    pal: {
      s: '#ffdcc2',
      S: '#f2b999',
      h: '#b5562e',
      H: '#d67a4a',
      T: '#8fd0ff',
      t: '#66a8dd',
      y: '#fff6e0',
      P: '#fff1d6',
      p: '#e6cfa8',
      F: '#ff9aa8',
      f: '#d9738a',
    },
  },
  look8: {
    name: '여자 4',
    sex: 'f',
    hair: 'bun',
    top: 'blouse',
    bottom: 'longSkirt',
    pet: 'bear',
    pal: {
      s: '#f7cda8',
      S: '#e3a980',
      h: '#3a2a45',
      H: '#5c4670',
      T: '#9b8fe0',
      t: '#7a6ec4',
      y: '#ffd27a',
      P: '#9b8fe0',
      p: '#7a6ec4',
      F: '#fff1d6',
      f: '#e6cfa8',
    },
  },
  look9: {
    name: '남자 5',
    sex: 'm',
    hair: 'wave',
    top: 'jacket',
    bottom: 'cargo',
    pet: 'cat',
    pal: {
      s: '#ffdcc2',
      S: '#f2b999',
      h: '#8a5434',
      H: '#b27a4f',
      T: '#7a8f5c',
      t: '#5f7246',
      y: '#fff1d6',
      P: '#d9c8a6',
      p: '#b8a683',
      F: '#4f3d4a',
      f: '#2d2129',
    },
  },
  look10: {
    name: '남자 6',
    sex: 'm',
    hair: 'slick',
    top: 'padding',
    bottom: 'jogger',
    pet: 'dog',
    pal: {
      s: '#c88e66',
      S: '#a9714e',
      h: '#2d2129',
      H: '#4f3d4a',
      T: '#5b6bbd',
      t: '#4553a0',
      y: '#fff1d6',
      P: '#3a3550',
      p: '#2a263c',
      F: '#f7f4ff',
      f: '#c9c3e0',
      b: '#d9805f',
    },
  },
  look11: {
    name: '여자 5',
    sex: 'f',
    hair: 'twintail',
    top: 'sailor',
    bottom: 'skirt',
    pet: 'rabbit',
    pal: {
      s: '#ffdcc2',
      S: '#f2b999',
      h: '#2d2129',
      H: '#4f3d4a',
      T: '#fff6e0',
      t: '#d8d1bb',
      y: '#6b8fd6',
      P: '#6b8fd6',
      p: '#4f6fb3',
      F: '#4f3d4a',
      f: '#2d2129',
    },
  },
  look12: {
    name: '여자 6',
    sex: 'f',
    hair: 'braid',
    top: 'overall',
    bottom: 'pantsF',
    pet: 'cat',
    pal: {
      s: '#e8b58c',
      S: '#cc9470',
      h: '#6b4226',
      H: '#8d5f3c',
      T: '#fff1d6',
      t: '#e6cfa8',
      y: '#ff9aa8',
      P: '#6f8fc0',
      p: '#557aa8',
      F: '#d9593f',
      f: '#a83f2c',
      b: '#e8916f',
    },
  },
} satisfies Record<string, Look>;
// 성별마다 고를 수 있는 머리와 옷
export const WARDROBE = {
  m: {
    hair: [
      'short',
      'curly',
      'sidepart',
      'crop',
      'mash',
      'wave',
      'slick',
      'undercut',
      'longM',
      'buzz',
      'afro',
      'manbun',
    ],
    top: ['hoodie', 'tee', 'shirt', 'sweat', 'jacket', 'padding', 'polo'],
    bottom: ['pants', 'shorts', 'cargo', 'jogger'],
  },
  f: {
    hair: [
      'long',
      'bob',
      'ponytail',
      'bun',
      'twintail',
      'wavy',
      'braid',
      'pixie',
      'hime',
      'sidebang',
      'spacebuns',
      'shortwave',
      'halfup',
      'afroF',
    ],
    top: ['knit', 'blouse', 'teeF', 'hoodieF', 'cardigan', 'sailor', 'overall'],
    bottom: ['skirt', 'shortsF', 'pantsF', 'longSkirt'],
  },
} satisfies Record<
  Sex,
  { hair: HairName[]; top: TopName[]; bottom: BottomName[] }
>;
const PERSON_FACE_PAL = {
  r: '#2b2137',
  w: '#ffffff',
  m: '#b4564f',
  M: '#e8857e',
};
// personOf가 쓰는 모습의 부분. 앱 회원의 모습(avatar.ts)도 이 모양으로 바꿔 그린다
export type Outfit = Pick<
  Look,
  'sex' | 'hair' | 'top' | 'bottom' | 'shoes' | 'pal'
>;
// 고개를 돌린 칸 수. -1은 왼쪽, 1은 오른쪽이다
export type Turn = -1 | 0 | 1;
// turn만큼 고개를 돌리면 눈·볼·입·속눈썹만 옆으로 옮기고 머리 모양과 얼굴 윤곽은 그대로 둔다
export function personOf(
  l: Outfit,
  e: Expression = 'default',
  turn: Turn = 0,
): Grid {
  const h: Hair = HAIRS[l.hair],
    pal = { b: '#ffa893', ...l.pal, ...PERSON_FACE_PAL };
  const down = (part: Layer): Layer =>
    l.sex === 'f' ? { ...part, y: part.y + 2 } : part; // 여자는 발끝을 맞추려고 머리와 얼굴을 2줄 내린다
  const aside = (part: Layer): Layer => ({
    ...part,
    rows: part.rows.map((r) => (turn < 0 ? r.slice(1) : '.'.repeat(turn) + r)),
  });
  const bottom = BOTTOMS[l.bottom],
    shoes = SHOES[l.sex][l.shoes ?? 'sneakers'];
  return sprite(
    24,
    32,
    [
      ...(h.back ? [down(h.back)] : []),
      down(HEAD),
      bottom,
      SKIRTS.includes(l.bottom) ? underSkirt(shoes, bottom) : shoes,
      TOPS[l.top],
      aside(down(FACES[e])),
      ...(l.sex === 'f' ? [aside(down(LASHES[e]))] : []),
      down(h.front),
    ],
    pal,
  );
}
export type LookKey = keyof typeof LOOKS;
export const person = (key: LookKey, e?: Expression) => personOf(LOOKS[key], e);
// 사람 옆에 펫을 세운다. 펫 그림의 맨 아랫줄을 사람 발끝 줄(30)에 맞춘다
export function besidePet(personGrid: Grid, petGrid: Grid): Grid {
  const g = blank(42, 32);
  place(g, personGrid, 0, 0);
  place(g, petGrid, 23, 30 - (petGrid.length - 1));
  return g;
}
export const withPet = (key: LookKey, petGrid: Grid, e?: Expression) =>
  besidePet(person(key, e), petGrid);

// ── 도트 방: 정면 시점. 창문, 별 유리병, 화분, 책장, 스탠드, 액자, 러그 ─────
export function room(key: LookKey, petGrid: Grid): Grid {
  const W = 120,
    H = 76,
    g = blank(W, H);
  const fill = (x: number, y: number, w: number, h: number, c: string) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (g[j]?.[i] !== undefined) g[j][i] = c;
  };
  fill(0, 0, W, 50, '#2f2a62');
  for (let y = 3; y < 48; y += 6)
    for (let x = y % 4 ? 3 : 7; x < W; x += 8) fill(x, y, 3, 1, '#352f6c'); // 벽지 무늬
  fill(0, 50, W, 26, '#4a3a73');
  fill(0, 50, W, 2, '#5d4b8c');
  for (let y = 56; y < H; y += 6) fill(0, y, W, 1, '#3f3166');
  for (const [x, y] of [
    [20, 57],
    [62, 57],
    [100, 57],
    [8, 63],
    [44, 63],
    [84, 63],
    [28, 69],
    [70, 69],
    [108, 69],
  ])
    fill(x, y, 1, 5, '#3f3166');
  // 스탠드 불빛
  for (const [r, c] of [
    [20, '#373170'],
    [15, '#3f3977'],
    [10, '#4a437f'],
  ] as const)
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y < r * r) {
          const px = 104 + x,
            py = 22 + y;
          if (g[py]?.[px] && py < 50) g[py][px] = c;
        }
  // 창문
  fill(44, 6, 34, 30, '#5a55a8');
  fill(46, 8, 30, 26, '#100c30');
  fill(60, 8, 2, 26, '#5a55a8');
  fill(46, 20, 30, 2, '#5a55a8');
  fill(41, 36, 40, 3, '#6b66ba');
  fill(41, 39, 40, 1, '#3b3478');
  for (const [x, y] of [
    [49, 11],
    [55, 15],
    [70, 10],
    [65, 16],
    [51, 26],
    [72, 25],
  ])
    fill(x, y, 1, 1, '#fff');
  fill(70, 11, 2, 1, '#ffe7a8');
  fill(68, 12, 3, 1, '#ffe7a8');
  fill(67, 13, 3, 3, '#ffe7a8');
  fill(68, 16, 3, 1, '#ffe7a8');
  fill(70, 17, 2, 1, '#ffe7a8'); // 달
  // 화분과 별 유리병
  fill(48, 31, 8, 5, '#d98a66');
  fill(47, 30, 10, 2, '#eaa27c');
  fill(51, 22, 2, 8, '#6fc396');
  fill(48, 25, 3, 2, '#8fdcae');
  fill(53, 23, 3, 2, '#8fdcae');
  fill(50, 18, 4, 4, '#ffb3c7');
  fill(51, 19, 2, 2, '#ffd27a');
  fill(66, 28, 8, 8, '#cfe3ff');
  fill(67, 26, 6, 2, '#c9ad72');
  fill(68, 30, 1, 1, '#ffc65c');
  fill(71, 31, 1, 1, '#ffc65c');
  fill(69, 33, 1, 1, '#ffc65c');
  fill(72, 34, 1, 1, '#ffc65c');
  fill(67, 29, 1, 5, '#eef5ff');
  // 책장
  fill(6, 14, 26, 38, '#553a66');
  fill(8, 16, 22, 10, '#3d2a4c');
  fill(8, 28, 22, 10, '#3d2a4c');
  fill(8, 40, 22, 10, '#3d2a4c');
  (
    [
      ['#ff9aa8', 9, 7],
      ['#8fd0ff', 12, 9],
      ['#ffd27a', 15, 6],
      ['#b9a4f2', 18, 8],
      ['#8fdcae', 21, 7],
    ] as const
  ).forEach(([c, x, h]) => fill(x, 26 - h, 2, h, c));
  (
    [
      ['#b9a4f2', 9, 8],
      ['#ff9aa8', 12, 6],
      ['#8fd0ff', 15, 9],
    ] as const
  ).forEach(([c, x, h]) => fill(x, 38 - h, 2, h, c));
  fill(22, 33, 5, 1, '#ffc65c');
  fill(23, 34, 3, 2, '#ffc65c');
  fill(24, 36, 1, 1, '#ffc65c');
  fill(23, 37, 3, 1, '#ffc65c'); // 트로피
  // 액자
  fill(84, 12, 12, 14, '#e5b866');
  fill(86, 14, 8, 10, '#fff1d6');
  fill(87, 20, 2, 3, '#8fdcae');
  fill(89, 18, 3, 5, '#8fdcae');
  // 스탠드
  fill(103, 24, 2, 28, '#c9a862');
  fill(99, 52, 10, 2, '#c9a862');
  fill(100, 18, 8, 2, '#ffe7a8');
  fill(99, 20, 10, 2, '#ffd27a');
  fill(98, 22, 12, 2, '#ffc65c');
  // 러그
  for (let y = -5; y <= 5; y++) {
    const w = Math.round(30 * Math.sqrt(1 - (y * y) / 30));
    fill(60 - w, 67 + y, w * 2, 1, '#6554a8');
  }
  // 운동화와 사람, 펫. 펫 그림의 맨 아랫줄을 사람 발끝 줄(71)에 맞춘다
  fill(92, 68, 6, 2, '#ff9aa8');
  fill(92, 70, 7, 1, '#fff');
  fill(100, 68, 6, 2, '#8fd0ff');
  fill(100, 70, 7, 1, '#fff');
  place(g, person(key), 42, 41);
  place(g, petGrid, 64, 71 - (petGrid.length - 1));
  return g;
}

// ── 이웃 방 방문: 정면 시점. 앱에서는 방 주인이 꾸민 그대로 보이고, 이 그림은 책장과 트로피, 꽃을 많이 쌓은 이웃 한 사람의 예시다 ─────
export const VISIT_COLORS = {
  teal: {
    wall: '#245560',
    dot: '#2c626d',
    floor: '#5b4250',
    edge: '#6f5362',
    line: '#4c3643',
    rug: '#c9825c',
    rugIn: '#dd9a72',
    curtain: '#e0a84f',
  },
  plum: {
    wall: '#4a2f63',
    dot: '#553870',
    floor: '#3f3a6b',
    edge: '#524c85',
    line: '#343060',
    rug: '#c9825c',
    rugIn: '#dd9a72',
    curtain: '#8fdcae',
  },
  rose: {
    wall: '#6b3a54',
    dot: '#774361',
    floor: '#4a3a5f',
    edge: '#5d4b75',
    line: '#3f3152',
    rug: '#6fae9c',
    rugIn: '#8fc9b6',
    curtain: '#ffd27a',
  },
};
const HAPPY_PET: PetPose = { eyes: 'happy', mouth: 'open' };
// 구도마다 [x, 표정]. 사람은 24칸, 펫은 약 20칸 폭이다
interface VisitScene {
  name: string;
  open?: boolean;
  me: [number, Expression];
  myPet: [number, PetPose];
  owner: [number, Expression];
  ownerPet: [number, PetPose];
  heart?: [number, number];
  trophyShine?: boolean;
  stickers?: boolean;
}
export const VISIT_SCENES = {
  door: {
    name: '현관에서 인사',
    open: true,
    me: [2, 'happy'],
    myPet: [24, HAPPY_PET],
    owner: [66, 'happy'],
    ownerPet: [88, HAPPY_PET],
  },
  shelf: {
    name: '책장 앞에서 구경',
    me: [26, 'happy'],
    myPet: [48, HAPPY_PET],
    owner: [76, 'default'],
    ownerPet: [97, {}],
    trophyShine: true,
  },
  pets: {
    name: '펫끼리 인사',
    me: [17, 'happy'],
    myPet: [39, HAPPY_PET],
    owner: [79, 'happy'],
    ownerPet: [59, HAPPY_PET],
    heart: [55, 47],
  },
  sleep: {
    name: '주인은 쿨쿨, 응원 두고 가기',
    me: [20, 'happy'],
    myPet: [42, HAPPY_PET],
    owner: [80, 'calm'],
    ownerPet: [60, { eyes: 'blink', mouth: 'rest', zzz: true }],
    stickers: true,
  },
} satisfies Record<string, VisitScene>;
const HEART_ROWS = [
  '.HH.hh.',
  'Hhhhhhh',
  'hhhhhhh',
  '.hhhhh.',
  '..hhh..',
  '...h...',
];
const heart = () =>
  sprite(
    9,
    8,
    [
      layer(
        1,
        HEART_ROWS.map((r) => `.${r}.`),
      ),
    ],
    { h: '#ff8fa6', H: '#ffc2cf' },
  );
// 머리 위에 띄우는 「나」 표시
const ME_TAG = [
  '.yyyyyyyy.',
  'yy#yy#yyyy',
  'yy#yy#yyyy',
  'yy#yy##yyy',
  'yy#yy#yyyy',
  'yy###yyyyy',
  '.yyyyyyyy.',
  '....yy....',
];
const meTag = () =>
  sprite(
    12,
    10,
    [
      layer(
        1,
        ME_TAG.map((r) => `.${r}.`),
      ),
    ],
    { y: '#ffd27a', '#': INK },
  );
const BOOKS = [
  '#ff9aa8',
  '#8fd0ff',
  '#ffd27a',
  '#b9a4f2',
  '#8fdcae',
  '#fff1d6',
];

export function visit(
  sceneKey: keyof typeof VISIT_SCENES,
  meKey: LookKey,
  ownerKey: LookKey,
  colorKey: keyof typeof VISIT_COLORS = 'teal',
): Grid {
  const s: VisitScene = VISIT_SCENES[sceneKey],
    c = VISIT_COLORS[colorKey];
  const W = 120,
    H = 76,
    g = blank(W, H);
  const fill = (x: number, y: number, w: number, h: number, col: string) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++)
        if (g[j]?.[i] !== undefined) g[j][i] = col;
  };
  fill(0, 0, W, 50, c.wall);
  for (let y = 7; y < 48; y += 6)
    for (let x = y % 4 ? 3 : 7; x < W; x += 8) fill(x, y, 3, 1, c.dot);
  fill(0, 50, W, 26, c.floor);
  fill(0, 50, W, 2, c.edge);
  for (let y = 56; y < H; y += 6) fill(0, y, W, 1, c.line);
  for (const [x, y] of [
    [20, 57],
    [62, 57],
    [100, 57],
    [8, 63],
    [44, 63],
    [84, 63],
    [28, 69],
    [70, 69],
    [108, 69],
  ])
    fill(x, y, 1, 5, c.line);
  // 줄 조명
  fill(0, 2, W, 1, '#1a1533');
  for (let x = 3; x < W; x += 9) {
    fill(x, 3, 3, 2, '#ffe7a8');
    fill(x + 1, 5, 1, 1, '#ffc65c');
  }
  // 문
  fill(3, 14, 22, 38, '#3d2a33');
  if (s.open) {
    fill(5, 16, 18, 36, '#ffe7a8');
    fill(5, 16, 4, 36, '#8a5a3c');
    fill(6, 18, 2, 32, '#a3714f'); // 열린 문과 복도 불빛
    for (let y = 52; y < 62; y++)
      fill(
        9 - Math.floor((y - 52) / 3),
        y,
        14 + Math.floor((y - 52) / 2),
        1,
        '#8a6a5f',
      );
  } else {
    fill(5, 16, 18, 36, '#8a5a3c');
    fill(7, 18, 14, 14, '#a3714f');
    fill(7, 35, 14, 15, '#a3714f');
    fill(19, 33, 2, 2, '#ffd27a');
  }
  if (s.stickers) {
    // 문에 붙은 응원 스티커
    fill(8, 20, 12, 4, '#ffd27a');
    fill(9, 21, 10, 1, '#b98a2f');
    fill(7, 26, 13, 4, '#9fe3c6');
    fill(8, 27, 11, 1, '#4f9a80');
    fill(9, 37, 11, 4, '#ffb3c7');
    fill(10, 38, 9, 1, '#c9607f');
  }
  // 가득 찬 책장
  fill(28, 8, 36, 44, '#5a3a45');
  for (const y of [10, 24, 38]) fill(30, y, 32, 12, '#3d2a33');
  const shelfBooks = (bottom: number, from: number, to: number) => {
    let n = from + bottom;
    for (let x = from; x < to; x += 3, n++) {
      const h = 6 + ((n * 7) % 5);
      fill(x, bottom - h, 2, h, BOOKS[n % BOOKS.length]);
    }
  };
  shelfBooks(22, 31, 61);
  shelfBooks(36, 31, 46);
  shelfBooks(50, 31, 61);
  // 트로피 둘
  for (const x of [46, 54]) {
    fill(x + 1, 27, 5, 1, '#ffe7a8');
    fill(x + 1, 28, 5, 3, '#ffc65c');
    fill(x, 28, 1, 2, '#e8a93f');
    fill(x + 6, 28, 1, 2, '#e8a93f');
    fill(x + 2, 31, 3, 1, '#e8a93f');
    fill(x + 3, 32, 1, 2, '#e8a93f');
    fill(x + 2, 34, 3, 2, '#ffc65c');
  }
  // 창문과 커튼
  fill(68, 8, 26, 24, '#5a55a8');
  fill(70, 10, 22, 20, '#100c30');
  fill(80, 10, 2, 20, '#5a55a8');
  fill(70, 19, 22, 2, '#5a55a8');
  for (const [x, y] of [
    [72, 13],
    [77, 16],
    [90, 12],
    [73, 25],
  ])
    fill(x, y, 1, 1, '#fff');
  fill(86, 12, 2, 1, '#ffe7a8');
  fill(84, 13, 3, 1, '#ffe7a8');
  fill(83, 14, 3, 2, '#ffe7a8');
  fill(84, 16, 3, 1, '#ffe7a8');
  fill(86, 17, 2, 1, '#ffe7a8');
  fill(65, 6, 6, 28, c.curtain);
  fill(91, 6, 6, 28, c.curtain);
  fill(67, 6, 1, 28, '#00000022');
  fill(94, 6, 1, 28, '#00000022');
  fill(64, 32, 34, 3, '#6b66ba');
  fill(64, 35, 34, 1, '#3b3478');
  // 창가의 별 유리병과 작은 화분
  fill(74, 24, 8, 8, '#cfe3ff');
  fill(75, 22, 6, 2, '#c9ad72');
  for (const [x, y] of [
    [75, 26],
    [78, 25],
    [76, 28],
    [79, 28],
    [77, 30],
    [75, 30],
  ])
    fill(x, y, 1, 1, '#ffc65c');
  fill(85, 27, 7, 5, '#d98a66');
  fill(84, 26, 9, 2, '#eaa27c');
  fill(88, 21, 1, 5, '#6fc396');
  fill(85, 22, 3, 2, '#8fdcae');
  fill(89, 23, 3, 2, '#8fdcae');
  // 액자 둘
  fill(99, 6, 10, 12, '#e5b866');
  fill(101, 8, 6, 8, '#fff1d6');
  fill(102, 12, 2, 3, '#8fdcae');
  fill(104, 10, 2, 5, '#ff9aa8');
  fill(110, 9, 8, 9, '#c9a862');
  fill(112, 11, 4, 5, '#cfe3ff');
  fill(113, 13, 2, 2, '#ffc65c');
  // 활짝 핀 큰 화분
  fill(106, 28, 2, 16, '#6fc396');
  fill(100, 34, 6, 3, '#8fdcae');
  fill(108, 30, 6, 3, '#8fdcae');
  fill(101, 39, 5, 2, '#6fc396');
  fill(108, 37, 6, 2, '#6fc396');
  fill(103, 21, 8, 8, '#ffb3c7');
  fill(101, 23, 12, 4, '#ffb3c7');
  fill(105, 23, 4, 4, '#ffd27a');
  fill(100, 46, 14, 8, '#d98a66');
  fill(98, 44, 18, 3, '#eaa27c');
  fill(100, 52, 14, 2, '#b96c4c');
  // 러그
  for (let y = -5; y <= 5; y++) {
    const w = Math.round(34 * Math.sqrt(1 - (y * y) / 36));
    fill(60 - w, 67 + y, w * 2, 1, c.rug);
  }
  for (let y = -3; y <= 3; y++) {
    const w = Math.round(28 * Math.sqrt(1 - (y * y) / 16));
    fill(60 - w, 67 + y, w * 2, 1, c.rugIn);
  }
  // 현관에 늘어난 운동화
  for (const [x, col] of [
    [5, '#ff9aa8'],
    [13, '#8fd0ff'],
  ] as const) {
    fill(x, 54, 6, 2, col);
    fill(x, 56, 7, 1, '#fff');
  }
  // 사람과 펫. 맨 아랫줄을 사람 발끝 줄(71)에 맞춘다
  const standPet = (kind: PetKind, [x, opt]: [number, PetPose]) => {
    const p = pet(kind, opt);
    place(g, p, x, 71 - (p.length - 1));
  };
  const myKind = LOOKS[meKey].pet,
    ownerKind = LOOKS[ownerKey].pet;
  place(g, person(ownerKey, s.owner[1]), s.owner[0], 41);
  standPet(ownerKind, s.ownerPet);
  place(g, person(meKey, s.me[1]), s.me[0], 41);
  standPet(myKind, s.myPet);
  place(g, meTag(), s.me[0] + 6, 33);
  if (s.heart) {
    place(g, heart(), ...s.heart);
    place(g, spark(3), s.heart[0] - 5, s.heart[1] + 1);
    place(g, spark(3), s.heart[0] + 10, s.heart[1] + 3);
  }
  if (s.trophyShine) {
    place(g, spark(5), 44, 24);
    place(g, spark(5), 60, 26);
    place(g, spark(3), 52, 25);
  }
  if (s.stickers) place(g, spark(8), 12, 30);
  if (s.open) place(g, heart(), s.owner[0] + 7, 33); // 방 주인의 반가운 인사
  return g;
}

// ── 도트 펫: 머리와 몸이 붙은 찹쌀떡 모양. 눈은 낮고 넓게, 입은 작게 ─────
// 눈·입은 몸 위에 얹는 조각이라 표정을 칸 그대로 갈아 끼운다
const EYES = {
  open: ['#', '#'],
  blink: ['.', '##'],
  happy: ['.#.', '#.#'],
  // 반짝 눈: 2칸으로 키운 눈의 왼쪽 위에 흰 반짝임 한 칸
  sparkle: ['h#', '##'],
};
const MOUTHS = {
  cat: ['.p.', '#.#'],
  dog: ['.#.', '#r#'],
  open: ['#r#', '.#.'],
  rest: ['.#.'],
};
const FACE_PAL = { '#': INK, r: '#f0727a', h: '#ffffff' };
const ZZZ = '#9b8fe0';

export type EyeName = keyof typeof EYES;
export type MouthName = keyof typeof MOUTHS;
interface PetKindData {
  name: string;
  eyeL: number;
  eyeR: number;
  eyeY: number;
  mouth: MouthName;
  mouthAt: [number, number];
  squash: number;
  blush: [number, number][];
  // 반짝 눈일 때 머리 위 양 모서리에 띄우는 노란 반짝이(spark(3)) 둘의 왼쪽 위. pet() 그림(뛰어오르지 않은 그림)의
  // 왼쪽 위에서 재고, 펫 칸과 대각선으로도 닿지 않게 띄운다. 그림 밖(음수)일 수 있다
  sparkles: [[number, number], [number, number]];
  muzzle?: [number, number][];
  pal: Palette;
  rows: string[];
}
export const PET_KINDS = {
  cat: {
    name: '치즈',
    eyeL: 2,
    eyeR: 10,
    eyeY: 5,
    mouth: 'cat',
    mouthAt: [5, 6],
    squash: 8,
    blush: [
      [0, 7],
      [11, 7],
    ],
    sparkles: [
      [-1, 0],
      [13, 0],
    ],
    pal: {
      o: '#f7ae62',
      O: '#dd8a3f',
      z: '#d9812f',
      P: '#ff9c8f',
      p: '#f0727a',
      b: '#ff8f7a',
      t: '#f7ae62',
      T: '#d9812f',
    },
    rows: [
      '.o.........o...',
      '.oP.......Po...',
      '.ooozozozooo...',
      '.ooooozooooo...',
      'ooooooooooooo..',
      'ooooooooooooo..',
      'ooooooooooooo.T',
      'ooooooooooooott',
      'ooooooooooooo..',
      '.OOOOOOOOOOO...',
      '..OO.....OO....',
    ],
  },
  dog: {
    name: '콩이',
    eyeL: 2,
    eyeR: 10,
    eyeY: 5,
    mouth: 'dog',
    mouthAt: [5, 6],
    squash: 8,
    blush: [
      [0, 7],
      [11, 7],
    ],
    sparkles: [
      [-1, 1],
      [13, 1],
    ],
    pal: {
      c: '#fbeedb',
      C: '#e6cda9',
      B: '#b97f58',
      A: '#935f3f',
      b: '#ffb19f',
      t: '#b97f58',
      T: '#935f3f',
    },
    rows: [
      '...ccccccc.....',
      '.BBcccccccBB...',
      'BBBcccccccBBB..',
      'BBBcccccccBBB..',
      'AAcccccccccAA..',
      'ccccccccccccc..',
      'ccccccccccccc.t',
      'ccccccccccccctt',
      'ccccccccccccc..',
      '.CCCCCCCCCCC...',
      '..CC.....CC....',
    ],
  },
  bear: {
    name: '달곰이',
    eyeL: 2,
    eyeR: 12,
    eyeY: 6,
    mouth: 'rest',
    mouthAt: [6, 7],
    squash: 9,
    blush: [
      [0, 8],
      [13, 8],
    ],
    sparkles: [
      [-1, 0],
      [15, 0],
    ],
    muzzle: [
      [6, 7],
      [7, 7],
      [8, 7],
      [5, 8],
      [6, 8],
      [7, 8],
      [8, 8],
      [9, 8],
    ],
    pal: {
      f: '#6d63bd',
      F: '#8a80d4',
      d: '#524a9c',
      y: '#ffe08a',
      w: '#f3e2c7',
      b: '#b98ad6',
    },
    rows: [
      '.ff.........ff.',
      'fFFf.......fFFf',
      'fFfffffyyffffFf',
      '.fffffyyffffff.',
      'ffffffyyfffffff',
      'fffffffyyffffff',
      'fffffffffffffffFF',
      'fffffffffffffffFF',
      'fffffffffffffffFF',
      '.fffffffffffff.',
      '..ddddddddddd..',
      '..dd.......dd..',
    ],
  },
  rabbit: {
    name: '당근이',
    eyeL: 2,
    eyeR: 10,
    eyeY: 7,
    mouth: 'cat',
    mouthAt: [5, 8],
    squash: 10,
    blush: [
      [0, 9],
      [11, 9],
    ],
    sparkles: [
      [0, 0],
      [15, 1],
    ],
    // 오른쪽 귀에 당근 머리핀(c 주황, C 그늘, g 잎)을 비스듬히 꽂았다. 귀 밖으로 튀어나오게 해서 윤곽선이 둘러지고,
    // 분홍 귀와 밝기가 비슷한 연한 주황 대신 진한 주황을 쓴다
    pal: {
      u: '#ffd3dc',
      U: '#f5a9ba',
      P: '#ff94aa',
      p: '#f0727a',
      b: '#ff8fa6',
      W: '#fff7f2',
      c: '#f2711c',
      C: '#c2501a',
      g: '#4fa35a',
    },
    rows: [
      '..uu.....uu....',
      '..uP.....Pu..g.',
      '..uP.....Puccg.',
      '..uP.....PcC...',
      '..uuuuuuucC....',
      '.uuuuuuuuuuu...',
      'uuuuuuuuuuuuu..',
      'uuuuuuuuuuuuuWW',
      'uuuuuuuuuuuuuWW',
      'uuuuuuuuuuuuuWW',
      'uuuuuuuuuuuuu..',
      '.UUUUUUUUUUU...',
      '..UU.....UU....',
    ],
  },
} satisfies Record<string, PetKindData>;
export type PetKind = keyof typeof PET_KINDS;
// pet()에 주는 표정과 자세. 입은 벌린 입·다문 입으로만 바꾼다(고양이 입의 p 색은 고양이·토끼 팔레트에만 있다)
export interface PetPose {
  eyes?: EyeName;
  mouth?: 'open' | 'rest';
  squash?: boolean;
  lift?: number;
  zzz?: boolean;
}

const stamp = (
  rows: string[][],
  part: readonly string[],
  x: number,
  y: number,
) =>
  part.forEach((r, j) =>
    [...r].forEach((c, i) => {
      if (c !== '.' && rows[y + j]?.[x + i] !== undefined)
        rows[y + j][x + i] = c;
    }),
  );

// 펫 한 장을 칸 배열로 만든다. squash는 몸을 한 칸 눌러 숨 쉬는 그림, lift는 뛰어오른 높이다
export function pet(
  kind: PetKind,
  { eyes = 'open', mouth, squash = false, lift = 0, zzz = false }: PetPose = {},
): Grid {
  const k: PetKindData = PET_KINDS[kind],
    width = Math.max(...k.rows.map((s) => s.length));
  const rows = k.rows.map((r) => [...r.padEnd(width, '.')]);
  for (const [x, y] of k.muzzle ?? []) rows[y][x] = 'w';
  for (const [x, y] of k.blush) {
    rows[y][x + 1] = 'b';
    rows[y][x] = 'b';
  }
  const eye = EYES[eyes],
    w = eye[0].length;
  // 2칸 눈은 바깥쪽으로 벌리고, 3칸 눈은 가운데를 맞춘다
  stamp(rows, eye, k.eyeL - (w > 1 ? 1 : 0), k.eyeY);
  stamp(rows, eye, k.eyeR - (w === 3 ? 1 : 0), k.eyeY);
  const mouthName = mouth ?? k.mouth;
  stamp(
    rows,
    MOUTHS[mouthName],
    k.mouthAt[0],
    k.mouthAt[1] + (mouthName === 'open' ? 1 : 0),
  ); // 벌린 입은 눈과 겹치지 않게 한 칸 아래로
  const drawn = squash ? rows.filter((_, i) => i !== k.squash) : rows;
  const h = rows.length + 2 + 3,
    top = h - 1 - drawn.length - lift; // 위쪽 3칸은 뛰어오르거나 z를 띄울 자리
  const g = sprite(
    width + 3,
    h,
    [
      layer(
        top,
        drawn.map((r) => `.${r.join('')}`),
      ),
    ],
    { ...k.pal, ...FACE_PAL },
  );
  if (zzz)
    ['###', '..#', '.#.', '###'].forEach((r, j) =>
      [...r].forEach((c, i) => {
        if (c === '#') g[j][width + i] = ZZZ;
      }),
    ); // 어두운 배경과 밝은 배경 모두에서 보이는 색
  return g;
}

// ── 별: 네 갈래로 반짝이는 칸 모양. 유리병과 건물 하늘에 쓴다 ─────────────
const SPARKS = {
  8: [
    '...aa...',
    '...aa...',
    '..aYYa..',
    'aaYWWYaa',
    'aaYWWYaa',
    '..aYYa..',
    '...aa...',
    '...aa...',
  ],
  5: ['..a..', '.aYa.', 'aYWYa', '.aYa.', '..a..'],
  3: ['.a.', 'aWa', '.a.'],
};
const SPARK_PAL = { a: '#f7b23f', Y: '#ffd96e', W: '#fff7cf' };
export type SparkSize = keyof typeof SPARKS;
export const spark = (size: SparkSize) =>
  sprite(size, size, [layer(0, SPARKS[size])], SPARK_PAL, null);
// 스티커와 날아가는 별: 진한 윤곽선을 두른 별
export const star = () =>
  sprite(
    10,
    10,
    [
      layer(
        1,
        SPARKS[8].map((r) => `.${r}`),
      ),
    ],
    SPARK_PAL,
  );
const MOON_ROWS = [
  '....mmm.....',
  '..mmmm......',
  '.mmmm.......',
  '.mmmm.......',
  'mmmmm.......',
  'mmmmm.......',
  'mmmmmm......',
  'mmmmmm.....m',
  'mmmmmmm...mm',
  '.mmmmmmmmmmm',
  '.Mmmmmmmmmm.',
  '..MMmmmmmm..',
  '....MMMM....',
];
export const moon = () =>
  sprite(
    14,
    15,
    [
      layer(
        1,
        MOON_ROWS.map((r) => `.${r}`),
      ),
    ],
    { m: '#ffe7a8', M: '#f5c86e' },
  );

// ── 별 유리병: 코르크 뚜껑과 유리 몸통. 별은 [크기, x, y]로 얹는다 ──────────
const JAR_ROWS = [
  '.......cccccccc',
  '.......cCCCCCCk',
  '.......CCCCCCkk',
  '......RRRRRRRRRR',
  '.......gggggggg',
  '.....gggggggggggg',
  '....gggggggggggggg',
  '...ggggggggggggggggg',
  '..gWWgggggggggggggdg',
  '..gWggggggggggggggdg',
  ...Array(5).fill('..gWggggggggggggggdg'),
  ...Array(8).fill('..ggggggggggggggggdg'),
  '..gggggggggggggggddg',
  '...ggggggggggggdddd',
  '....dddddddddddddd',
];
const JAR_PAL = {
  c: '#e9d199',
  C: '#c9ad72',
  k: '#a58b55',
  R: '#f2f9ff',
  g: '#d6ebff',
  d: '#a8cdf2',
  W: '#ffffff',
};
export const JAR_W = 22,
  JAR_H = 28;
export function jar(
  stars: readonly (readonly [SparkSize, number, number])[] = [],
): Grid {
  const g = sprite(JAR_W, JAR_H, [layer(1, JAR_ROWS)], JAR_PAL);
  for (const [size, x, y] of stars) place(g, spark(size), x, y);
  return g;
}
// 앱 유리병에 드는 별 [x, y, 색]. 앞에서부터 차례로 든다(별이 늘어도 먼저 든 별은 그대로다).
// 별을 위에서 하나씩 떨어뜨려 다른 별에 겹치거나 옆으로 붙기 직전에 멈추게 한 결과를 그대로 적었다
const JAR_PILE = [
  [5, 22, 0],
  [12, 22, 2],
  [9, 19, 1],
  [15, 19, 2],
  [2, 19, 0],
  [6, 16, 0],
  [12, 16, 1],
  [15, 13, 0],
  [9, 13, 1],
  [3, 13, 2],
  [6, 10, 0],
  [12, 10, 2],
  [2, 8, 2],
  [15, 7, 2],
  [9, 7, 0],
  [5, 5, 0],
] as const;
// 금색, 주황, 연노랑
const PILE_TINTS = [
  SPARK_PAL,
  { a: '#f29a3a', Y: '#ffc65c', W: '#fff1c4' },
  { a: '#f5c451', Y: '#ffe9a6', W: '#ffffff' },
];
export const JAR_CAPACITY = JAR_PILE.length;
// 앱 내 방의 빈 유리병. 사이트 병(jar)과 같은 모양에서 오른쪽만 한 칸 더 나오던 어깨 줄(8번째)을 왼쪽과 맞추고,
// 유리 몸통을 반투명으로 칠해 뒤의 벽이 비친다. 사이트 병은 사이트 개편 때 맞춘다
const GLASS_JAR_ROWS = JAR_ROWS.map((row, y) =>
  y === 7 ? '...gggggggggggggggg' : row,
);
const GLASS_PAL = {
  ...JAR_PAL,
  g: '#e6f4ff38',
  d: '#bfe0ff99',
  R: '#f2f9ffdd',
};
export const glassJar = (): Grid =>
  sprite(JAR_W, JAR_H, [layer(1, GLASS_JAR_ROWS)], GLASS_PAL);
const pileStar = (tint: number) =>
  sprite(5, 5, [layer(0, SPARKS[5])], PILE_TINTS[tint], null);
// 유리 안 칸의 색(뚜껑·입구 테두리·윤곽선은 뺀다)
const GLASS_INSIDE = new Set<Cell>([GLASS_PAL.g, GLASS_PAL.d, JAR_PAL.W]);
// 떨어지는 별은 병목 가운데(별 왼쪽 끝 x)의 입구 테두리에 가려진 줄(y)에서 시작한다
const FALL_FROM = [8, 1] as const;
// 떨어지는 별의 왼쪽 위 [x, y](병 그림 안)
export type JarFall = readonly [x: number, y: number];
// 별 count개가 든 앱 유리병. 유리 반짝임(흰 칸)을 별 위에 다시 그려 별이 유리 안에 든 것처럼 보이게 한다.
// fall을 주면 count+1번째 별이 그 자리에서 떨어지는 중이고, 유리 안 칸에만 그린다(병목으로 들어오는 것처럼 보인다)
export function starJar(count: number, fall?: JarFall): Grid {
  const empty = glassJar();
  const g = empty.map((row) => [...row]);
  for (const [x, y, tint] of JAR_PILE.slice(0, count))
    place(g, pileStar(tint), x, y);
  const next = JAR_PILE[count];
  if (fall && next)
    pileStar(next[2]).forEach((row, dy) =>
      row.forEach((c, dx) => {
        const x = fall[0] + dx,
          y = fall[1] + dy;
        if (c && GLASS_INSIDE.has(empty[y]?.[x] ?? null)) g[y][x] = c;
      }),
    );
  empty.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c === JAR_PAL.W) g[y][x] = c;
    }),
  );
  return g;
}
// index번째(0부터) 별이 떨어지며 지나는 자리(starJar의 fall). 병목에서 쌓일 자리 바로 위까지 곧게 비스듬히 내려오고,
// 한 장마다 1·1·2·2·3·3…줄씩 내려가 점점 빨라진다. 다음 장은 별이 쌓인 starJar(index + 1)이다
export function starFall(index: number): JarFall[] {
  const to = JAR_PILE[index];
  if (!to) return [];
  const [fx, fy] = FALL_FROM,
    [tx, ty] = to;
  const path: JarFall[] = [];
  for (let y = fy, n = 0; y < ty; n++) {
    path.push([Math.round(fx + ((tx - fx) * (y - fy)) / (ty - fy)), y]);
    y += Math.floor(n / 2) + 1;
  }
  return path;
}

// ── 화분 4단계: 같은 화분에서 새싹 → 줄기 → 봉오리 → 꽃으로 자란다 ─────────
const POT = layer(23, [
  '.....ssssssssssssss',
  '....RRRRRRRRRRRRRRRR',
  '....rrrrrrrrrrrrrrrr',
  '.....HTTTTTTTTTTTTdd',
  '.....HTTTTTTTTTTTTdd',
  '......HTTTTTTTTTTdd',
  '......TTTTTTTTTTTdd',
  '.......dddddddddd',
]);
const STEM = '...........ee...........';
const LOWER_LEAVES = [
  '....lll....ee...........',
  '...lllLll..ee...........',
  '....lLLLLllee...........',
  '......lLLLLee...........',
  STEM,
  '...........ee..lll......',
  '...........eelLLl.......',
  '...........eeLl.........',
  STEM,
];
const MIDDLE_LEAF = [
  '...........ee...lll.....',
  '...........ee.lllLll....',
  '...........eelLLLLl.....',
  '...........eeLLLl.......',
];
const PLANTS = [
  layer(18, [
    '.......lll....lll.......',
    '......lllLl..lLlll......',
    '.......lLLLeeLLLl.......',
    '.........LLeeLL.........',
    STEM,
  ]),
  layer(7, [
    '...........ll...........',
    '..........llll..........',
    '..........lLLl..........',
    ...MIDDLE_LEAF,
    ...LOWER_LEAVES.slice(0, 4),
    ...LOWER_LEAVES.slice(4),
  ]),
  layer(0, [
    '...........pp...........',
    '..........pPPp..........',
    '.........pPPPPp.........',
    '.........pPPPPp.........',
    '.........lpPPpl.........',
    '..........llll..........',
    STEM,
    '.....lll...ee...........',
    '....lllLl..ee...........',
    '......lLLLlee...........',
    ...MIDDLE_LEAF,
    ...LOWER_LEAVES,
  ]),
  layer(0, [
    '..........pppp..........',
    '....ppp..pPPPPp..ppp....',
    '...pPPPp.pPPPPp.pPPPp...',
    '...pPPPPppPPPPppPPPPp...',
    '....pPPPPPyyyyPPPPPp....',
    '.....ppPPyYYYYyPPpp.....',
    '....pPPPPyYYYYyPPPPp....',
    '...pPPPPPPyyyyPPPPPPp...',
    '...pPPPPppPPPPppPPPPp...',
    '....pppp.pPPPPp.pppp....',
    '..........pPPp..........',
    STEM,
    STEM,
    ...LOWER_LEAVES.slice(0, 4),
    STEM,
    ...MIDDLE_LEAF,
    STEM,
  ]),
];
const POT_PAL = {
  s: '#5a3b3a',
  R: '#f2b08a',
  r: '#e39a74',
  T: '#d98a66',
  H: '#eaa27c',
  d: '#b96c4c',
  e: '#5fb489',
  l: '#8fdcae',
  L: '#6fc396',
  p: '#f58aa8',
  P: '#ffb3c7',
  y: '#ffc65c',
  Y: '#ffe08a',
};
export const POT_W = 24,
  POT_H = 32;
export const pot = (stage: number) =>
  sprite(POT_W, POT_H, [PLANTS[stage], POT], POT_PAL);

// ── 창문: 빈 창, 켜진 창, 차분한 창, 스탠드 창, 내 창. 안쪽 모습은 따로 겹친다 ─
// 반투명 칸은 아래 칸과 섞어 불투명한 색으로 얹는다. 칸마다 색을 하나만 두기 때문이다
const mix = (under: Cell, over: string): string => {
  if (over.length < 9 || !under) return over;
  const ch = (c: string, i: number) =>
      parseInt(c.slice(1 + i * 2, 3 + i * 2), 16),
    a = ch(over, 3) / 255;
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(ch(over, i) * a + ch(under, i) * (1 - a))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};
export const blendOn = (dst: Grid, src: Grid, ox: number, oy: number) =>
  src.forEach((r, y) =>
    r.forEach((c, x) => {
      if (c) dst[oy + y][ox + x] = mix(dst[oy + y][ox + x], c);
    }),
  );
const box =
  (g: Grid) => (x: number, y: number, w: number, h: number, c: string) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (g[j]?.[i] !== undefined) g[j][i] = c;
  };
const LAMP_ROWS = [
  '..ssss..',
  '.ssssss.',
  'gggggggg',
  '...pp...',
  '...pp...',
  '...pp...',
  '..pppp..',
];
const WINDOW_LIGHT = {
  on: ['#ffeab5', '#ffd98a', '#ffc765', '#6a4a52'],
  cream: ['#fff7e0', '#ffefc4', '#ffe3a4', '#7a5a58'],
  mine: ['#fffef6', '#fff8d8', '#ffefb8', '#ffffff'],
};
export type WindowKind = 'off' | 'lamp' | keyof typeof WINDOW_LIGHT;
export function windowPane(kind: WindowKind, w: number, h: number): Grid {
  const g = blank(w, h),
    fill = box(g);
  if (kind === 'off') {
    fill(0, 0, w, h, '#241d4f');
    fill(1, 1, w - 2, h - 2, '#3b3580');
    fill(2, 2, 2, 1, '#4f49a5');
    fill(2, 3, 1, 1, '#4f49a5');
    fill(w - 4, h - 3, 2, 1, '#312c6e');
  } else if (kind === 'lamp') {
    // 스탠드 하나만 켠 창. 어두운 방의 책상 위에 탁상 스탠드가 있다
    fill(0, 0, w, h, '#5a3b46');
    fill(1, 1, w - 2, h - 2, '#8a5636');
    const lamp = sprite(
      8,
      7,
      [layer(0, LAMP_ROWS)],
      { g: '#ffd98a', s: '#fff1c4', p: '#4a2f3a' },
      null,
    );
    place(g, lamp, Math.floor((w - 8) / 2), h - 9);
    fill(1, h - 2, w - 2, 1, '#4a2f3a');
  } else {
    const [top, mid, low, frame] = WINDOW_LIGHT[kind],
      third = Math.round((h - 2) / 3);
    fill(0, 0, w, h, frame);
    fill(1, 1, w - 2, h - 2, mid);
    fill(1, 1, w - 2, third, top);
    fill(1, h - 1 - third, w - 2, third, low);
  }
  return g;
}
// 창 안쪽 모습: 맨 아래 칸을 창틀 위에 맞춰 얹는 실루엣이다
const VIEW_ROWS = {
  person: [
    '..sss..',
    '.sssss.',
    '.sssss.',
    '..sss..',
    '.sssss.',
    'sssssss',
    'sssssss',
  ],
  cat: [
    's...s..',
    'sssss..',
    'sssss..',
    '.sss...',
    'sssss.s',
    'sssss.s',
    'ssssss.',
  ],
  mine: [
    '..mmm.....',
    '.mmmmm....',
    '.mmmmm....',
    '..mmm.....',
    '.mmmmm.m.m',
    'mmmmmmmmmm',
    'mmmmmmmmmm',
  ],
  plant: ['.l.l.', 'lllll', '.lll.', '..l..', '.ttt.', '.ttt.'],
};
const VIEW_PAL: Palette = {
  s: '#9a5f38d9',
  l: '#5fa877',
  t: '#b9674a',
  m: '#e0a860',
};
const CURTAIN = '#c9744f70',
  CURTAIN_DARK = '#b0583a99';
export type WindowView = 'curtain' | keyof typeof VIEW_ROWS;
export function windowView(
  name: WindowView,
  w: number,
  h: number,
  x = 2,
): Grid {
  const g = blank(w, h),
    fill = box(g);
  if (name === 'curtain') {
    // 한쪽으로 걷은 커튼. 주름은 세로줄로 넣는다
    const cw = Math.round((w - 2) * 0.45);
    fill(1, 1, cw, h - 2, CURTAIN);
    for (let i = 2; i < cw; i += 2) fill(i, 1, 1, h - 2, CURTAIN_DARK);
    return g;
  }
  const rows = VIEW_ROWS[name];
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c !== '.') g[h - 1 - rows.length + j][x + i] = VIEW_PAL[c];
    }),
  );
  return g;
}
const CLOSED_CURTAIN = (w: number, h: number) => {
  const g = blank(w, h),
    fill = box(g);
  fill(1, 1, w - 2, h - 2, '#4a437f');
  for (let i = 2; i < w - 2; i += 3) fill(i, 1, 1, h - 2, '#3f3977');
  fill(1, 1, w - 2, 1, '#2f2a62');
  return g;
};

// ── 벽돌 벽: 이어 붙이는 타일. 줄눈은 흐리고 벽돌 몇 장만 색을 다르게 한다 ─
export function wallTile() {
  const S = 32,
    g = blank(S, S),
    fill = box(g);
  fill(0, 0, S, S, '#2f2a62');
  for (let y = 3; y < S; y += 4) fill(0, y, S, 1, '#29245a');
  for (let r = 0; r < 8; r++)
    for (let x = r % 2 ? 4 : 0; x < S; x += 8) fill(x, r * 4, 1, 3, '#29245a');
  for (const [x, y, c] of [
    [1, 0, '#38326f'],
    [17, 4, '#38326f'],
    [9, 12, '#26215a'],
    [25, 16, '#38326f'],
    [5, 20, '#26215a'],
    [13, 28, '#38326f'],
    [29, 8, '#26215a'],
    [21, 24, '#38326f'],
  ] as const)
    fill(x, y, 7, 3, c);
  return g;
}

// ── 이웃 건물: 창문 16개 중 9개가 켜져 있다. 칸마다 손으로 다르게 놓는다 ─────
// 창문 칸의 크기와 열(XS)·층(YS) 자리
const TW = 11,
  TH = 12,
  TXS = [20, 38, 56, 74],
  TYS = [25, 41, 57, 73];
// lit에 [층, 열]을 주면 그 꺼진 창문에 불을 켠다(앱 로그인 화면이 창문을 켰다 끈다)
export function tower(
  lit: readonly (readonly [row: number, col: number])[] = [],
) {
  const S = 104,
    g = blank(S, S),
    fill = box(g),
    WALL = '#2f2a62';
  // 하늘: 별과 초승달
  for (const [x, y] of [
    [5, 8],
    [12, 30],
    [3, 52],
    [96, 34],
    [99, 14],
    [8, 76],
    [100, 62],
    [44, 4],
    [60, 9],
    [33, 2],
  ])
    fill(x, y, 1, 1, '#fff');
  place(g, spark(5), 3, 18);
  place(g, spark(3), 95, 46);
  for (const [y, x, w] of [
    [3, 86, 4],
    [4, 84, 4],
    [5, 83, 3],
    [6, 83, 3],
    [7, 83, 3],
    [8, 84, 4],
    [9, 86, 4],
  ])
    fill(x, y, w, 1, '#ffe7a8');
  // 지붕 위: 물탱크와 안테나, 화분 몇 개
  fill(24, 7, 15, 10, '#4a437f');
  fill(24, 7, 15, 1, '#5a55a8');
  fill(36, 8, 3, 9, '#3b3478');
  fill(26, 11, 11, 1, '#3b3478');
  fill(27, 17, 2, 3, '#241f52');
  fill(34, 17, 2, 3, '#241f52');
  fill(74, 5, 1, 15, '#8a84c4');
  fill(71, 8, 7, 1, '#8a84c4');
  fill(72, 11, 5, 1, '#8a84c4');
  fill(74, 3, 1, 2, '#ff8f8f');
  fill(52, 16, 5, 3, '#d98a66');
  fill(52, 13, 2, 3, '#6fc396');
  fill(55, 14, 2, 2, '#8fdcae');
  fill(60, 17, 4, 2, '#b96c4c');
  fill(61, 15, 2, 2, '#6fc396');
  // 벽과 처마
  fill(14, 22, 76, 82, WALL);
  fill(14, 22, 2, 82, '#38326f');
  fill(87, 22, 3, 82, '#26215a');
  fill(12, 19, 80, 3, '#4a437f');
  fill(12, 19, 80, 1, '#5a55a8');
  fill(12, 22, 80, 1, '#1f1a45');
  for (const [x, y, c] of [
    [20, 25, '#38326f'],
    [33, 37, '#38326f'],
    [52, 28, '#26215a'],
    [69, 39, '#38326f'],
    [34, 54, '#26215a'],
    [51, 69, '#38326f'],
    [69, 54, '#38326f'],
    [32, 70, '#26215a'],
    [18, 53, '#26215a'],
    [70, 70, '#26215a'],
    [50, 37, '#26215a'],
    [17, 88, '#38326f'],
    [76, 92, '#38326f'],
    [24, 96, '#26215a'],
  ] as const)
    fill(x, y, 5, 1, c);
  // 층 나누는 띠
  fill(16, 86, 71, 2, '#3f3977');
  // 창문 16개: [켜짐 종류, 안쪽 모습, 안쪽 모습의 x]
  const W = TW,
    H = TH,
    XS = TXS,
    YS = TYS;
  const GRID: [WindowKind, (WindowView | 'closed')?, number?][][] = [
    [['on', 'person', 2], ['off', 'closed'], ['cream', 'plant', 5], ['off']],
    [['off'], ['lamp'], ['off', 'closed'], ['on', 'cat', 1]],
    [['cream', 'curtain'], ['off'], ['mine', 'mine', 0], ['on', 'person', 1]],
    [['off', 'closed'], ['on', 'plant', 1], ['lamp'], ['off']],
  ];
  GRID.forEach((row, r) =>
    row.forEach(([drawn, view, vx], c) => {
      const kind =
        drawn === 'off' && lit.some(([lr, lc]) => lr === r && lc === c)
          ? 'on'
          : drawn;
      const x = XS[c],
        y = YS[r];
      if (kind === 'mine') {
        fill(x - 3, y - 3, W + 6, H + 6, '#6e5a78');
        fill(x - 2, y - 2, W + 4, H + 4, '#a58578');
        fill(x - 1, y - 1, W + 2, H + 2, '#e6b878');
      } else if (kind !== 'off') fill(x - 1, y - 1, W + 2, H + 2, '#6e5a78');
      place(g, windowPane(kind, W, H), x, y);
      if (view === 'closed') place(g, CLOSED_CURTAIN(W, H), x, y);
      else if (view) blendOn(g, windowView(view, W, H, vx), x, y);
      fill(x - 1, y + H, W + 2, 1, kind === 'off' ? '#4a437f' : '#6b66ba'); // 창턱
    }),
  );
  place(g, spark(5), XS[2] + 3, YS[2] - 5); // 내 창문 위의 별
  // 창밖 살림: 꽃 상자, 실외기, 담쟁이
  const flowerBox = (x: number, y: number) => {
    fill(x, y, 9, 2, '#b96c4c');
    (
      [
        [0, '#ffb3c7'],
        [3, '#ffd27a'],
        [6, '#ffb3c7'],
      ] as const
    ).forEach(([d, c]) => {
      fill(x + d, y - 1, 2, 1, '#6fc396');
      fill(x + d + 1, y - 2, 1, 1, c);
    });
  };
  flowerBox(57, 38);
  flowerBox(39, 86 - 1);
  fill(75, 70, 8, 3, '#8a84c4');
  fill(76, 71, 4, 1, '#5a55a8');
  fill(21, 38, 8, 3, '#8a84c4');
  fill(22, 39, 4, 1, '#5a55a8');
  for (const [x, y, h] of [
    [16, 96, 8],
    [15, 90, 6],
    [16, 83, 7],
    [17, 78, 5],
    [16, 72, 6],
    [17, 68, 4],
  ])
    fill(x, y, 1, h, '#3f8a66');
  for (const [x, y] of [
    [14, 100],
    [17, 97],
    [13, 93],
    [16, 91],
    [14, 87],
    [17, 85],
    [18, 80],
    [15, 77],
    [14, 73],
    [17, 72],
    [18, 68],
    [16, 66],
  ]) {
    fill(x, y, 2, 2, '#5fb489');
    fill(x, y, 1, 1, '#8fdcae');
  }
  // 현관: 줄무늬 차양, 불 켜진 문, 번지 판, 화분, 가로등
  fill(44, 92, 16, 12, '#1f1a45');
  fill(45, 93, 7, 11, '#5a3f7a');
  fill(53, 93, 6, 11, '#5a3f7a');
  fill(46, 94, 5, 4, '#ffd98a');
  fill(54, 94, 4, 4, '#ffd98a');
  fill(50, 100, 1, 2, '#ffd27a');
  fill(54, 100, 1, 2, '#ffd27a');
  for (let i = 0; i < 20; i++)
    fill(42 + i, 89, 1, 3, i % 4 < 2 ? '#ff9aa8' : '#fff1d6');
  fill(42, 92, 20, 1, '#c9607a');
  fill(64, 92, 5, 7, '#fff1d6');
  for (const y of [93, 95, 97]) fill(65, y, 3, 1, '#4f4695');
  fill(67, 94, 1, 1, '#4f4695');
  fill(67, 96, 1, 1, '#4f4695'); // 번지 판 숫자 3
  fill(36, 100, 6, 4, '#d98a66');
  fill(37, 96, 4, 4, '#6fc396');
  fill(38, 97, 2, 1, '#8fdcae');
  fill(70, 100, 6, 4, '#d98a66');
  fill(71, 97, 4, 3, '#6fc396');
  fill(72, 96, 1, 1, '#ffb3c7');
  fill(74, 97, 1, 1, '#ffb3c7');
  fill(7, 86, 1, 18, '#8a84c4');
  fill(5, 83, 5, 3, '#ffe7a8');
  fill(5, 82, 5, 1, '#8a84c4');
  fill(5, 86, 5, 1, '#8a84c4');
  return g;
}

// 불을 켠 창문 하나(틀·창턱 포함)와 건물 안 자리. 꺼진 건물 위에 겹쳐 창문이 켜지는 것을 보인다
export function towerWindow(row: number, col: number) {
  const x = TXS[col] - 1,
    y = TYS[row] - 1;
  const grid = tower([[row, col]])
    .slice(y, y + TH + 2)
    .map((r) => r.slice(x, x + TW + 2));
  return { x, y, grid };
}

// 칸을 색별 경로 하나로 묶는다. 앱은 이것을 react-native-svg의 Path로 그린다
export function colorPaths(g: Grid): { fill: string; d: string }[] {
  const byColor = new Map<string, string>();
  g.forEach((r, y) => {
    for (let x = 0; x < r.length;) {
      const c = r[x];
      if (!c) {
        x++;
        continue;
      }
      let e = x;
      while (r[e + 1] === c) e++;
      byColor.set(
        c,
        (byColor.get(c) ?? '') + `M${x} ${y}h${e - x + 1}v1h-${e - x + 1}z`,
      );
      x = e + 1;
    }
  });
  return [...byColor].map(([fill, d]) => ({ fill, d }));
}

// 색별 경로를 SVG 글로 만들어 파일을 줄인다. 페이지에 넣는 그림에 쓴다
export const paths = (g: Grid): string =>
  colorPaths(g)
    .map(({ fill, d }) => `<path fill="${fill}" d="${d}"/>`)
    .join('');
