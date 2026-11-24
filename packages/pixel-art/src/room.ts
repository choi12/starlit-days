// 앱 내 방 그림: 화면 크기에 맞춘 세로 방의 배치와 방 꾸미기대로 그린 배경(벽·바닥·문·창문·별 선반·러그), 벽지 아이템 그림, 별 선반의 작은 병, 창밖 반짝임, 머리 위 하트, 펫 말풍선 꼬리, 꾸미기 칸 테두리, 이웃 방 이름 리본 끝, 방·소식·방명록 화면의 작은 아이콘(편지·꾸미기·소식 점·방명록·방문·휴지통·자물쇠)
import {
  INK,
  JAR_H,
  JAR_W,
  blank,
  layer,
  moon,
  place,
  sprite,
  type Grid,
} from './pixel-art.ts';
import { itemStage, roomItem } from './room-items.ts';
import {
  DEFAULT_ROOM_STYLE,
  ROOM_CURTAINS,
  ROOM_FLOORS,
  ROOM_PATTERNS,
  ROOM_RUGS,
  ROOM_WALLS,
  type RoomPatternName,
  type RoomStyle,
} from './room-style.ts';

// 화면 폭에 꼭 들어가야 하는 가운데 폭(칸). 화면이 넓으면 양옆 벽·바닥이 늘어난다
export const ROOM_CORE_W = 120;
// 바닥 선에서 별 선반 위 지금 병 꼭대기까지, 위 상태 표시와 2칸 띄운다
const SHELF_Y = -86;
const WALL_MIN = -SHELF_Y + JAR_H + 2;
// 캐릭터·펫이 러그 위에 서고 아래에 바닥이 조금 남는 높이
const FLOOR_MIN = 60;
// 위 상태 표시 아래로 꼭 필요한 높이(칸)
export const ROOM_MIN_H = WALL_MIN + FLOOR_MIN;
// 꾸미지 않은 방의 연라일락 벽과 밝은 오크 바닥. 캐릭터는 바닥 앞에 서고, 바닥과 윤곽선 대비가 8.77(검은 머리 9.79)이다
export const ROOM_WALL = ROOM_WALLS.lilac.base;
export const ROOM_FLOOR = ROOM_FLOORS.oak.base;

// 키울 물건 종류: 화분(창가), 액자(벽), 책장(가구), 운동화(현관 매트), 편지함(문 옆)
export type RoomItemKind = 'pot' | 'frame' | 'shelf' | 'shoes' | 'mailbox';
export interface Point {
  x: number;
  y: number;
}
// 물건이 놓이는 칸. 물건 그림은 칸 크기로 그려 칸의 왼쪽 위에 얹는다
export interface RoomSlot extends Point {
  w: number;
  h: number;
}
// 펫이 서는 자리. y에 펫 그림의 맨 아랫줄을 맞추고, 오른쪽 자리는 x에 펫의 왼쪽 끝을, 왼쪽 자리는 오른쪽 끝을 맞춘다
export interface PetSpot extends Point {
  side: 'left' | 'right';
}
// 방에 놓인 키울 물건. slot은 그 종류 칸의 번호, days는 끝낸 날 수다(단계는 itemStage로 정한다)
export interface PlacedItem {
  kind: RoomItemKind;
  slot: number;
  days: number;
}
export interface RoomLayout {
  w: number;
  h: number;
  // 바닥의 첫 줄
  floorY: number;
  // 지금 병(starJar)의 왼쪽 위
  jar: Point;
  // 가득 찬 작은 병(miniJar)의 왼쪽 위. 앞에서부터 채운다
  fullJars: Point[];
  // 사람(avatarPerson, 24×32)의 왼쪽 위
  person: Point;
  // 펫 자리. 첫째가 처음 자리(사람 오른쪽)다
  petSpots: PetSpot[];
  // 이웃 방에 손님이 왔을 때의 자리(person·petSpots 대신 쓴다)
  visit: VisitLayout;
  // 창밖에서 반짝일 별. twinkle()의 가운데 칸이 여기에 온다
  twinkles: Point[];
  slots: Record<RoomItemKind, RoomSlot[]>;
}
// 손님(내 사람, 24×32)은 문 쪽, 방 주인은 그 오른쪽에 서서 서로 마주 보고, 펫은 각자 바깥쪽 자리에 서서 움직이지 않는다
export interface VisitLayout {
  guest: Point;
  owner: Point;
  guestPet: PetSpot;
  ownerPet: PetSpot;
}

// 물건 칸. x는 가운데 폭의 왼쪽 끝에서, y는 바닥 선에서 잰다(음수는 위)
const SLOTS = {
  // 화분 그림의 맨 아랫줄(윤곽선)이 창턱 바로 위에 온다. 창문 가운데(64)를 두고 좌우로 놓는다
  pot: [
    { x: 47, y: -38, w: 13, h: 20 },
    { x: 68, y: -38, w: 13, h: 20 },
  ],
  // 책장 위 가운데. 못에 거는 줄까지 칸에 든다
  frame: [{ x: 96, y: -60, w: 16, h: 20 }],
  // 바닥에 서는 가구라 칸의 맨 아랫줄이 벽의 맨 아랫줄이다. 낮은 책장 위에 트로피가 올라갈 자리를 둔다
  shelf: [{ x: 90, y: -27, w: 28, h: 27 }],
  // 현관 매트 위에 운동화가 한 켤레씩 늘어선다
  shoes: [{ x: 0, y: 0, w: 28, h: 10 }],
  // 문과 커튼 사이 벽
  mailbox: [{ x: 24, y: -49, w: 14, h: 22 }],
} as const satisfies Record<RoomItemKind, readonly RoomSlot[]>;

// 종류마다 방에 놓을 수 있는 물건 수
export const ROOM_ITEM_SLOTS = Object.fromEntries(
  Object.entries(SLOTS).map(([kind, slots]) => [kind, slots.length]),
) as Record<RoomItemKind, number>;

// 창문 틀. 위·아래는 바닥 선에서 잰다
const WIN = { x: 44, w: 38, top: -72, bottom: -18 };
// 창밖 별(창문 틀 왼쪽 위에서). 앞의 여섯은 둘레 한 칸도 하늘이라 반짝일 수 있다
const SKY_STARS = [
  [11, 12],
  [32, 21],
  [6, 34],
  [27, 38],
  [12, 44],
  [22, 31],
  [5, 6],
  [7, 22],
  [14, 19],
  [33, 46],
] as const;
const TWINKLING = 6;
// 별 선반 위 지금 병의 왼쪽 끝. 병 가운데가 창문·러그 가운데(64)에 온다
const JAR_X = 53;
const MINI_W = 9,
  MINI_H = 11;
// 선반에 놓는 가득 찬 병 수. 지금 병 양옆에 넷씩
export const SHELF_FULL_JARS = 8;

// 이웃 방에서 손님 사람의 왼쪽 끝(가운데 폭에서)과 두 사람 그림 사이 칸 수. 넷이 러그 가운데에 모인다
const VISIT_GUEST_X = 36;
const VISIT_GAP = 6;

// 화면이 w×h칸이고 위쪽 top칸을 상태 표시줄·위 상태 표시가 덮을 때의 배치.
// 가구는 바닥 선에 붙어 있고, 남는 높이는 위쪽 벽과 아래쪽 바닥이 반씩 나눈다
export function roomLayout(w: number, h: number, top: number): RoomLayout {
  const ox = Math.floor((w - ROOM_CORE_W) / 2);
  const spare = Math.max(0, h - top - ROOM_MIN_H);
  const floorY = top + WALL_MIN + Math.floor(spare / 2);
  const rugY = rugCenter(floorY, h);
  const person = { x: ox + 43, y: rugY - 30 };
  const guest = { x: ox + VISIT_GUEST_X, y: person.y };
  const owner = { x: guest.x + 24 + VISIT_GAP, y: person.y };
  const jar = { x: ox + JAR_X, y: floorY + SHELF_Y - JAR_H };
  // 지금 병 오른쪽, 왼쪽을 번갈아 바깥으로 한 칸씩 띄워 놓는다
  const fullJars: Point[] = [];
  for (let k = 0; k < SHELF_FULL_JARS / 2; k++)
    fullJars.push(
      { x: jar.x + JAR_W + 1 + k * (MINI_W + 1), y: floorY + SHELF_Y - MINI_H },
      { x: jar.x - (k + 1) * (MINI_W + 1), y: floorY + SHELF_Y - MINI_H },
    );
  const at = ({ x, y, w: sw, h: sh }: RoomSlot) => ({
    x: ox + x,
    y: floorY + y,
    w: sw,
    h: sh,
  });
  return {
    w,
    h,
    floorY,
    jar,
    fullJars,
    person,
    // besidePet과 같이 사람 오른쪽 23칸, 사람 발끝 줄(30)에 펫 맨 아랫줄
    petSpots: [
      { x: person.x + 23, y: person.y + 30, side: 'right' },
      { x: person.x + 1, y: person.y + 30, side: 'left' },
    ],
    // 펫 자리는 petSpots와 같이 사람에게서 잰다
    visit: {
      guest,
      owner,
      guestPet: { x: guest.x + 1, y: guest.y + 30, side: 'left' },
      ownerPet: { x: owner.x + 23, y: owner.y + 30, side: 'right' },
    },
    twinkles: SKY_STARS.slice(0, TWINKLING).map(([x, y]) => ({
      x: ox + WIN.x + x,
      y: floorY + WIN.top + y,
    })),
    slots: {
      pot: SLOTS.pot.map(at),
      frame: SLOTS.frame.map(at),
      shelf: SLOTS.shelf.map(at),
      shoes: SLOTS.shoes.map(at),
      mailbox: SLOTS.mailbox.map(at),
    },
  };
}

// 러그 가운데 줄: 바닥 가운데보다 조금 위
const rugCenter = (floorY: number, h: number) =>
  floorY + Math.max(30, Math.round((h - floorY) * 0.48));

// 펫 그림을 그 자리에 얹을 왼쪽 위
export function petTopLeft(spot: PetSpot, petGrid: Grid): Point {
  const w = petGrid[0].length;
  return {
    x: spot.side === 'right' ? spot.x : spot.x - w + 1,
    y: spot.y - petGrid.length + 1,
  };
}

// 가득 찬 작은 병 9×11
const MINI_ROWS = [
  '...ccc...',
  '...CCk...',
  '..RRRRR..',
  '..gYaYg..',
  '.gaYwYad.',
  '.WYawaYd.',
  '.WaYYwad.',
  '.gwaYaYd.',
  '.gYaYwad.',
  '.gaYaYYd.',
  '..ddddd..',
];
export const miniJar = (): Grid =>
  sprite(
    MINI_W,
    MINI_H,
    [layer(0, MINI_ROWS)],
    {
      c: '#e9d199',
      C: '#c9ad72',
      k: '#a58b55',
      R: '#f2f9ff',
      g: '#d6ebff',
      d: '#a8cdf2',
      W: '#ffffff',
      a: '#f7b23f',
      Y: '#ffd96e',
      w: '#fff7cf',
    },
    null,
  );

// 창밖 별이 반짝일 때 얹는 3×3 한 장
export const twinkle = (): Grid =>
  sprite(
    3,
    3,
    [layer(0, ['.a.', 'aWa', '.a.'])],
    { a: '#ffe7a8', W: '#ffffff' },
    null,
  );

// 사람·펫 머리 위에 뜨고 이웃 방 응원 버튼에도 쓰는 하트 7×6(윤곽선 포함). 편지함 하트(5×4)와 같은 모양에 윤곽선을 둘렀다
export const heart = (): Grid =>
  sprite(7, 6, [layer(1, ['.pp.pp', '.pwppp', '..ppp', '...p'])], {
    p: '#f2457a',
    w: '#ffffff',
  });

// 펫 말풍선의 색. 상자는 앱이 칸 크기로 모서리를 한 칸 깎아 그리고, 꼬리는 아래 그림을 얹는다
export const BUBBLE = { fill: '#ffffff', ink: INK } as const;
// 말풍선 꼬리. 'down'(5×4)은 펫이 아래에 있을 때 상자 아래 테두리를 열고 나오고, 'left'(4×5)는 펫이 왼쪽에 있을 때 왼쪽 테두리를 열고 나온다.
// 테두리 줄(둘째 줄·셋째 열)은 가운데 세 칸만 흰색으로 열고 양끝은 상자 테두리가 그리게 비운다. 그 안쪽 한 줄도 흰색이라,
// 화면 화소에 맞추다 꼬리가 상자와 1화소쯤 어긋나도 테두리 아래로 선이 삐져나오지 않는다
const TAILS = {
  down: ['.www.', '.www.', '.kwk.', '..k..'],
  left: ['....', '.kww', 'kwww', '.kww', '....'],
};
export function bubbleTail(side: keyof typeof TAILS): Grid {
  const rows = TAILS[side];
  return sprite(
    rows[0].length,
    rows.length,
    [layer(0, rows)],
    { k: BUBBLE.ink, w: BUBBLE.fill },
    null,
  );
}

// 내 방 위 소식 버튼의 편지 13×10. 크림색으로 채우고 덮개 선은 비워 버튼 바탕이 보이게 한다
const LETTER_ROWS = [
  'ccccccccccccc',
  'c.ccccccccc.c',
  'cc.ccccccc.cc',
  'ccc.ccccc.ccc',
  'cccc.ccc.cccc',
  'ccccc...ccccc',
  'ccccccccccccc',
  'ccccccccccccc',
  'ccccccccccccc',
  'ccccccccccccc',
];
export const letter = (): Grid =>
  sprite(13, 10, [layer(0, LETTER_ROWS)], { c: '#fff4dc' }, null);

// 내 방 위 꾸미기 버튼의 스탠드 조명과 안락의자 16×10. 편지·방명록 아이콘과 같은 크림에 연보라 그림자(윤곽선 없음)
const DECORATE_ROWS = [
  '.ccc............',
  'ccccc...wwwwww..',
  'lllll..wccccccc.',
  '..l....cccccccc.',
  '..l...w.cccccc.w',
  '..l...cw......wc',
  '..l...cssssssssc',
  '..l...cllllllllc',
  '..l...llllllllll',
  '.lll...l......l.',
];
export const decorateIcon = (): Grid =>
  sprite(
    16,
    10,
    [layer(0, DECORATE_ROWS)],
    { c: '#fff4dc', w: '#fffdf6', s: '#c9c3e0', l: '#9c8fe0' },
    null,
  );

// 새 소식·새 방명록 글이 있을 때 편지(소식 버튼)·말풍선(「방명록」 버튼) 오른쪽 위에 겹치는 빨간 점 4×4
export const newsDot = (): Grid =>
  sprite(
    4,
    4,
    [layer(0, ['.rr.', 'rrrr', 'rrrr', '.rr.'])],
    { r: '#ff4d4d' },
    null,
  );

// 「방명록」 버튼(내 방·이웃 방)과 소식의 방명록 글 수 줄에 쓰는 말풍선 10×9(윤곽선 포함). 크림 말풍선에 보라 글줄, 꼬리는 왼쪽 아래
export const guestbookIcon = (): Grid =>
  sprite(
    10,
    9,
    [
      layer(1, [
        '.wwwwwwww',
        '.wllllllw',
        '.wwwwwwww',
        '.wlllwwww',
        '.wwwwwwww',
        '..ww',
        '..w',
      ]),
    ],
    { w: '#fff4dc', l: '#9c8fe0' },
  );

// 소식의 「이웃 n명이 놀러 왔어요」 줄에 쓰는 집 10×9(윤곽선 포함). 하트와 같은 분홍 지붕에 크림 벽, 노란 문
export const visitIcon = (): Grid =>
  sprite(
    10,
    9,
    [
      layer(1, [
        '....pp',
        '...pppp',
        '..pppppp',
        '.pppppppp',
        '..wwwwww',
        '..wwyyww',
        '..wwyyww',
      ]),
    ],
    { p: '#f2457a', w: '#fff4dc', y: '#ffd27a' },
  );

// 방명록 글을 지우는 휴지통 9×10. 어두운 글 바탕 위에 흐린 보라로 칠하고 윤곽선은 두지 않는다
export const trashIcon = (): Grid =>
  sprite(
    9,
    10,
    [
      layer(0, [
        '...ccc...',
        'ccccccccc',
        '.........',
        '.ccccccc.',
        '.c.c.c.c.',
        '.c.c.c.c.',
        '.c.c.c.c.',
        '.c.c.c.c.',
        '.ccccccc.',
      ]),
    ],
    { c: '#c4bce8' },
    null,
  );

// 방명록 비밀글 표시와 쓰는 판의 「비밀글」 체크에 쓰는 자물쇠 9×10(윤곽선 포함). 말풍선·친구 아이콘과 같은 크림 몸통에 보라 고리, 가운데 열쇠 구멍
export const lockIcon = (): Grid =>
  sprite(
    9,
    10,
    [
      layer(1, [
        '...sss',
        '..s...s',
        '..s...s',
        '.bbbbbbb',
        '.bbbkbbb',
        '.bbbkbbb',
        '.bbbbbbb',
        '.bbbbbbb',
      ]),
    ],
    { s: '#c4bce8', b: '#fff4dc', k: INK },
  );

// 이웃 방 아래 가운데 이름표 리본의 높이(칸)와 색. 가운데는 앱이 같은 색 상자로 채우고 양끝에 홈이 파인 끝 조각을 붙인다
export const RIBBON_H = 20;
export const RIBBON_COLOR = '#f2457a';
// 리본 끝 조각 6×20. 바깥쪽 가운데가 두 줄마다 한 칸씩 4칸 깊이로 파인다. 'left'는 왼쪽 끝, 'right'는 그 좌우를 뒤집은 것이다
export function ribbonEnd(side: 'left' | 'right'): Grid {
  const g = blank(6, RIBBON_H);
  for (let y = 0; y < RIBBON_H; y++) {
    const depth = Math.floor(Math.min(y, RIBBON_H - 1 - y) / 2);
    for (let x = depth; x < 6; x++)
      g[y][side === 'left' ? x : 5 - x] = RIBBON_COLOR;
  }
  return g;
}

// 꾸미기 상태에서 물건 칸 둘레에 두르는 점선. 칸보다 사방 한 칸씩 커서(w+2 × h+2) 칸의 왼쪽 위에서
// 한 칸 왼쪽 위에 얹는다. 밝은 벽·바닥과 어두운 밤 창문 위에서 모두 보이게 어두운 점과 크림 점을 번갈아 찍는다
export const SLOT_LINE = ['#231a4a', '#fff4dc'] as const;
export function slotOutline(w: number, h: number): Grid {
  const g = blank(w + 2, h + 2);
  for (let y = 0; y < h + 2; y++)
    for (let x = 0; x < w + 2; x++) {
      const edge = x === 0 || y === 0 || x === w + 1 || y === h + 1;
      if (edge) g[y][x] = SLOT_LINE[(x + y) % 2];
    }
  return g;
}

type Fill = (x: number, y: number, fw: number, fh: number, c: string) => void;
// 그림 g에 사각형을 칠하는 도구. 그림 밖으로 나간 칸은 버린다
const filler =
  (g: Grid): Fill =>
  (x, y, fw, fh, c) => {
    for (let j = y; j < y + fh; j++)
      for (let i = x; i < x + fw; i++) if (g[j]?.[i] !== undefined) g[j][i] = c;
  };

// 벽지 무늬를 벽의 top줄부터 bottom줄 앞까지 c색으로 그린다. 가로 자리는 8칸마다이고 가운데 폭의 왼쪽 끝(ox)에 맞춘다
function wallPattern(
  fill: Fill,
  kind: RoomPatternName,
  c: string,
  ox: number,
  w: number,
  top: number,
  bottom: number,
) {
  // k번째 줄의 첫 가로 자리. 줄마다 4칸씩 엇갈린다
  const start = (k: number) => ((ox + (k % 2 ? 7 : 3)) % 8) - 8;
  switch (kind) {
    // 엇갈린 짧은 가로 선(3×1)
    case 'dash':
      for (let y = top + 3, k = 0; y < bottom - 2; y += 6, k++)
        for (let x = start(k); x < w; x += 8) fill(x, y, 3, 1, c);
      return;
    // 엇갈린 둥근 점(모서리를 깎은 4×4)
    case 'dot':
      for (let y = top + 3, k = 0; y + 6 < bottom; y += 7, k++)
        for (let x = start(k); x < w; x += 8) {
          fill(x + 1, y, 2, 4, c);
          fill(x, y + 1, 4, 2, c);
        }
      return;
    // 세로 줄(2칸 폭)
    case 'stripe':
      for (let x = start(0); x < w; x += 8) fill(x, top, 2, bottom - top, c);
      return;
  }
}

// 표에 있는 이름. 앱보다 새 서버가 준 모르는 이름이면 fallback(기본 꾸미기의 이름)이다
const known = <T extends object>(table: T, key: string, fallback: keyof T) =>
  Object.hasOwn(table, key) ? (key as keyof T) : fallback;

// 꾸미기 화면의 벽 아이템 그림 w×h칸: 벽 바탕에 벽지 무늬
export function wallSwatch(
  style: Pick<RoomStyle, 'wall' | 'pattern'>,
  w: number,
  h: number,
): Grid {
  const d = DEFAULT_ROOM_STYLE;
  const wall = ROOM_WALLS[known(ROOM_WALLS, style.wall, d.wall)];
  const pattern = known(ROOM_PATTERNS, style.pattern, d.pattern);
  const g = blank(w, h);
  const fill = filler(g);
  fill(0, 0, w, h, wall.base);
  wallPattern(fill, pattern, wall.pattern, 0, w, 0, h);
  return g;
}

// 방 배경: 벽·바닥·문·현관 매트·창문·커튼·창턱·별 선반·러그와 선반의 가득 찬 병, 칸에 놓인 물건.
// 벽·벽지 무늬·바닥·러그·커튼은 방 꾸미기(style)대로 칠하고, 문·창틀·창턱·별 선반은 벽 색을 따른다.
// 지금 병·사람·펫은 배치의 자리에 따로 얹는다(움직이거나 자주 바뀐다).
// 앱보다 새 서버가 준 것 가운데 이 배치에 없는 종류나 칸의 물건은 그리지 않고, 모르는 꾸미기 이름의 부분은 기본 꾸미기로 그린다
export function roomBackground(
  l: RoomLayout,
  fullJars: number,
  items: readonly PlacedItem[] = [],
  style: RoomStyle = DEFAULT_ROOM_STYLE,
): Grid {
  const { w, h, floorY } = l;
  const ox = Math.floor((w - ROOM_CORE_W) / 2);
  const up = (n: number) => floorY - n;
  const g = blank(w, h);
  const fill = filler(g);
  const d = DEFAULT_ROOM_STYLE;
  const wall = ROOM_WALLS[known(ROOM_WALLS, style.wall, d.wall)];
  const floor = ROOM_FLOORS[known(ROOM_FLOORS, style.floor, d.floor)];
  const rug = ROOM_RUGS[known(ROOM_RUGS, style.rug, d.rug)];
  const curtain = ROOM_CURTAINS[known(ROOM_CURTAINS, style.curtain, d.curtain)];
  const pattern = known(ROOM_PATTERNS, style.pattern, d.pattern);

  // 벽과 천장 쪽 그늘, 벽지 무늬, 걸레받이
  fill(0, 0, w, floorY, wall.base);
  fill(0, 0, w, 3, wall.shade);
  fill(0, 3, w, 1, wall.shadeLight);
  wallPattern(fill, pattern, wall.pattern, ox, w, 4, floorY - 2);
  fill(0, floorY - 2, w, 2, wall.shade);

  // 나무 바닥. 널 줄 간격이 아래(앞)로 갈수록 넓어진다
  fill(0, floorY, w, h - floorY, floor.base);
  fill(0, floorY, w, 2, floor.light);
  for (let y = floorY, k = 0, rowH = 5; y < h; k++) {
    for (let x = ((k * 37) % 41) - 41; x < w; x += 41)
      fill(x + 20, y + 1, 1, rowH, floor.line);
    fill(0, y + rowH, w, 1, floor.line);
    y += rowH + 1;
    if (k % 2) rowH++;
  }

  // 문과 손잡이
  const dx = ox + 3;
  fill(dx, up(46), 20, 46, wall.doorFrame);
  fill(dx + 2, up(44), 16, 44, wall.door);
  fill(dx + 4, up(41), 12, 15, wall.doorInset);
  fill(dx + 4, up(23), 12, 19, wall.doorInset);
  fill(dx + 5, up(40), 10, 1, wall.doorLight);
  fill(dx + 5, up(22), 10, 1, wall.doorLight);
  fill(dx + 13, up(26), 3, 3, '#ffd27a');
  fill(dx + 14, up(25), 1, 1, '#fff1d6');
  // 현관 매트
  fill(ox + 1, floorY + 2, 25, 6, '#e992b3');
  fill(ox + 2, floorY + 3, 23, 4, '#f2aec7');
  for (let x = ox + 3; x < ox + 25; x += 3)
    fill(x, floorY + 5, 1, 1, '#e992b3');

  // 창문: 밤하늘과 달
  const wx = ox + WIN.x,
    wTop = floorY + WIN.top,
    wh = WIN.bottom - WIN.top;
  fill(wx, wTop, WIN.w, wh, wall.frame);
  fill(wx + 2, wTop + 2, WIN.w - 4, wh - 4, '#100c30');
  fill(wx + 18, wTop + 2, 2, wh - 4, wall.frame);
  fill(wx + 2, wTop + 26, WIN.w - 4, 2, wall.frame);
  for (const [x, y] of SKY_STARS) fill(wx + x, wTop + y, 1, 1, '#ffffff');
  place(g, moon(), wx + 22, wTop + 4);
  // 커튼 봉과 묶은 커튼
  fill(wx - 5, wTop - 3, WIN.w + 10, 2, wall.trimDark);
  fill(wx - 6, wTop - 4, 2, 4, '#ffd27a');
  fill(wx + WIN.w + 4, wTop - 4, 2, 4, '#ffd27a');
  for (const cx of [wx - 4, wx + WIN.w - 2]) {
    fill(cx, wTop - 1, 6, 30, curtain.base);
    fill(cx + 2, wTop - 1, 1, 30, curtain.dark);
    fill(cx + 4, wTop - 1, 1, 30, curtain.light);
    fill(cx + 1, wTop + 29, 4, 2, '#ffd27a');
    fill(cx + 1, wTop + 31, 4, 6, curtain.base);
    fill(cx, wTop + 37, 6, 8, curtain.base);
    fill(cx + 2, wTop + 31, 1, 14, curtain.dark);
  }
  // 창턱. 화분 칸 둘이 이 위에 놓인다
  fill(ox + 40, floorY + WIN.bottom, 48, 3, wall.trim);
  fill(ox + 40, floorY + WIN.bottom + 3, 48, 1, wall.trimDark);

  // 별 선반과 받침. 가운데에 지금 병, 양옆에 가득 찬 병이 놓인다
  const shelfY = floorY + SHELF_Y;
  fill(ox + 11, shelfY, 106, 2, wall.trim);
  fill(ox + 11, shelfY + 2, 106, 1, wall.trimDark);
  fill(ox + 14, shelfY + 3, 2, 3, wall.trimDark);
  fill(ox + 112, shelfY + 3, 2, 3, wall.trimDark);
  for (const p of l.fullJars.slice(0, fullJars)) place(g, miniJar(), p.x, p.y);

  // 러그: 바깥 테두리와 안쪽
  const rugY = rugCenter(floorY, h);
  for (let y = -6; y <= 6; y++) {
    const rw = Math.round(32 * Math.sqrt(1 - (y * y) / 42));
    fill(ox + 64 - rw, rugY + y, rw * 2, 1, rug.base);
  }
  for (let y = -4; y <= 4; y++) {
    const rw = Math.round(26 * Math.sqrt(1 - (y * y) / 25));
    fill(ox + 64 - rw, rugY + y, rw * 2, 1, rug.light);
  }

  for (const { kind, slot, days } of items) {
    const at = (l.slots[kind] as RoomSlot[] | undefined)?.[slot];
    if (at) place(g, roomItem(kind, itemStage(days)), at.x, at.y);
  }
  return g;
}
