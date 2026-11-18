// 앱 「이웃」 탭의 높은 건물 그림: 화면 크기에 맞춘 밤하늘·건물·길의 배치와 배경, 내 창문 하나와 이웃 창문들, 친구 목록의 창문
import {
  blank,
  blendOn,
  moon,
  place,
  spark,
  windowPane,
  windowView,
  type Grid,
  type WindowKind,
  type WindowView,
} from './pixel-art.ts';
import type { Point, RoomSlot } from './room.ts';

// 창문은 4열 × 5층이고 그중 하나가 내 창문이다. api는 이 수만큼 이웃 칸을 채운다
const COLUMNS = 4;
const FLOORS = 5;
export const BUILDING_NEIGHBORS = COLUMNS * FLOORS - 1;

// 화면 폭에 꼭 들어가야 하는 가운데 폭(칸). 화면이 넓으면 양옆 하늘·길이 늘어난다
export const BUILDING_CORE_W = 120;
// 건물 몸통(가운데 폭의 왼쪽 끝에서)과 창문 칸의 크기·자리. 창문 y는 길 선(건물 맨 아랫줄 다음 줄)에서 잰다
const BODY = { x: 9, w: 102 };
const WIN_W = 16,
  WIN_H = 17;
const COL_X = [16, 40, 64, 88];
// 층 높이와 1층(현관) 높이. 1층 위에 층을 나누는 띠 2줄이 있다
const FLOOR_H = 24;
const GROUND_H = 26;
const winTop = (row: number) => -GROUND_H - (FLOORS - row) * FLOOR_H + 3;
const ROOF_Y = -GROUND_H - FLOORS * FLOOR_H;
// 내 창문 자리(층, 열). 가운데 층이다
const MINE = { row: 2, col: 2 };
// 길 선 위로 꼭 필요한 높이: 처마·지붕 위 물탱크·안테나·달과 그 위 하늘
const ABOVE_GROUND = -ROOF_Y + 22;
// 길 선 아래로 꼭 필요한 높이(보도)
const STREET_MIN = 8;
// 위 상태 표시 아래로 꼭 필요한 높이(칸). 내 방(ROOM_MIN_H)과 같아서 두 탭의 칸 크기가 같다
export const BUILDING_MIN_H = ABOVE_GROUND + STREET_MIN;

// 밤하늘. 맨 위는 앱 바탕색과 같고 길 쪽으로 조금씩 밝아진다
const SKY = ['#150f3a', '#1a1345', '#201852', '#271e5e'] as const;
const WALL = '#2f2a62';
// 차도와 가운데 점선. 점선은 차도가 이 줄 수 이상일 때만 긋는다
const ROAD = '#1f1a45',
  ROAD_LINE = '#5a55a8';
const ROAD_LINE_MIN = 5;

export interface BuildingLayout {
  w: number;
  h: number;
  // 길 선: 건물 맨 아랫줄 다음 줄
  groundY: number;
  // 내 창문(틀 안쪽 창)
  mine: RoomSlot;
  // 이웃 창문. 칸 번호 순서다
  neighbors: RoomSlot[];
  // 하늘에서 반짝일 별. twinkle()의 가운데 칸이 여기에 온다
  twinkles: Point[];
}

// 창문 자리(층, 열). 위층 왼쪽부터 오른쪽으로, 내 창문을 빼고 칸 번호를 매긴다
const NEIGHBOR_CELLS = Array.from({ length: COLUMNS * FLOORS }, (_, i) => ({
  row: Math.floor(i / COLUMNS),
  col: i % COLUMNS,
})).filter(({ row, col }) => row !== MINE.row || col !== MINE.col);

// 하늘에서 반짝이는 별(가운데 폭의 왼쪽 끝과 길 선에서). 둘레 한 칸도 하늘이다
const TWINKLES = [
  [3, -128],
  [5, -72],
  [116, -112],
  [114, -50],
  [52, -165],
  [104, -162],
] as const;

// 화면이 w×h칸이고 위쪽 top칸을 상태 표시줄·위 상태 표시가 덮을 때의 배치.
// 건물은 길 선에 서 있고, 남는 높이는 위쪽 하늘과 아래쪽 길이 반씩 나눈다
export function buildingLayout(
  w: number,
  h: number,
  top: number,
): BuildingLayout {
  const ox = Math.floor((w - BUILDING_CORE_W) / 2);
  const spare = Math.max(0, h - top - BUILDING_MIN_H);
  const groundY = top + ABOVE_GROUND + Math.floor(spare / 2);
  const at = ({ row, col }: { row: number; col: number }): RoomSlot => ({
    x: ox + COL_X[col],
    y: groundY + winTop(row),
    w: WIN_W,
    h: WIN_H,
  });
  return {
    w,
    h,
    groundY,
    mine: at(MINE),
    neighbors: NEIGHBOR_CELLS.map(at),
    twinkles: TWINKLES.map(([x, y]) => ({ x: ox + x, y: groundY + y })),
  };
}

// 켜진 이웃 창문의 모습(칸 번호마다): [불빛, 안쪽 모습, 안쪽 모습의 x]
const LIT_LOOKS: [WindowKind, WindowView?, number?][] = [
  ['on', 'person', 2],
  ['cream', 'plant', 9],
  ['on', 'curtain'],
  ['lamp'],
  ['cream', 'cat', 3],
  ['on', 'plant', 2],
  ['on', 'person', 7],
  ['cream', 'curtain'],
  ['on', 'cat', 8],
  ['lamp'],
  ['cream', 'person', 4],
  ['on'],
  ['on', 'plant', 9],
  ['cream', 'cat', 2],
  ['on', 'curtain'],
  ['cream', 'person', 8],
  ['lamp'],
  ['on', 'cat', 5],
  ['cream', 'plant', 3],
];

// 틀·창턱까지 그린 창문 하나((w+2)×(h+2)칸, 창은 (1, 1)부터 w×h). 켜진 창만 틀을 두르고,
// 꺼진 창은 틀 자리를 비워 뒤 바탕이 보이게 한다. 맨 아랫줄은 창턱이다
function framedWindow(
  kind: WindowKind,
  w: number,
  h: number,
  view?: WindowView,
  vx?: number,
): Grid {
  const g = blank(w + 2, h + 2);
  if (kind !== 'off') for (const row of g) row.fill('#6e5a78');
  place(g, windowPane(kind, w, h), 1, 1);
  if (view) blendOn(g, windowView(view, w, h, vx), 1, 1);
  g[h + 1].fill(kind === 'off' ? '#4a437f' : '#6b66ba');
  return g;
}

// 친구 목록 줄의 창문 13×14칸. 오늘 할 일을 끝낸 친구는 불 켜진 창 안에 사람 그림자, 아니면 꺼진 창이다
export const friendWindow = (lit: boolean): Grid =>
  lit ? framedWindow('on', 11, 12, 'person', 2) : framedWindow('off', 11, 12);

// 빈 방: 끝까지 내린 블라인드
function blinds(w: number, h: number): Grid {
  const g = blank(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      g[y][x] = edge ? '#241d4f' : y % 2 ? '#2c265e' : '#363074';
    }
  return g;
}

// 건물 배경: 밤하늘·달·별, 건물·창문, 1층 현관, 길.
// 이웃 창문은 칸 번호 순서로 켜짐(true)·꺼짐(false)·빈 방(null)이고, 칸 수보다 짧으면 나머지는 빈 방이다
export function buildingBackground(
  l: BuildingLayout,
  mineLit: boolean,
  neighbors: readonly (boolean | null)[],
): Grid {
  const { w, h, groundY } = l;
  const ox = Math.floor((w - BUILDING_CORE_W) / 2);
  const g = blank(w, h);
  const fill = (x: number, y: number, fw: number, fh: number, c: string) => {
    for (let j = y; j < y + fh; j++)
      for (let i = x; i < x + fw; i++) if (g[j]?.[i] !== undefined) g[j][i] = c;
  };
  // 가운데 폭의 왼쪽 끝과 길 선에서 잰 자리에 칠한다
  const at = (x: number, y: number, fw: number, fh: number, c: string) =>
    fill(ox + x, groundY + y, fw, fh, c);

  // 하늘: 길 선 위를 넷으로 나눠 아래로 갈수록 밝게, 경계는 한 줄씩 엇갈려 섞는다
  const band = Math.ceil(groundY / SKY.length);
  for (let y = 0; y < groundY; y++)
    for (let x = 0; x < w; x++) {
      const k = Math.floor(y / band);
      const edge = y % band === 0 && k > 0 && (x + y) % 2 === 0;
      g[y][x] = SKY[Math.min(SKY.length - 1, edge ? k - 1 : k)];
    }
  // 흩뿌린 별: 길 선과 가운데 폭 기준의 자리로 정해서 화면 크기가 달라도 건물 둘레 모습이 같다
  for (let y = 0; y < groundY - 30; y++)
    for (let x = 0; x < w; x++) {
      const n = ((x - ox) * 73856093) ^ ((y - groundY) * 19349663);
      if ((n >>> 0) % 89 === 0) g[y][x] = (n >>> 0) % 3 ? '#cfc6ff' : '#ffffff';
    }
  for (const p of l.twinkles) fill(p.x, p.y, 1, 1, '#ffffff');
  place(g, moon(), ox + 4, groundY + ROOF_Y - 19);

  // 지붕 위: 물탱크, 안테나와 빨간 불, 화분
  const r = ROOF_Y;
  at(26, r - 13, 15, 10, '#4a437f');
  at(26, r - 13, 15, 1, '#5a55a8');
  at(38, r - 12, 3, 9, '#3b3478');
  at(28, r - 9, 11, 1, '#3b3478');
  at(29, r - 3, 2, 3, '#241f52');
  at(36, r - 3, 2, 3, '#241f52');
  at(94, r - 16, 1, 16, '#8a84c4');
  at(91, r - 13, 7, 1, '#8a84c4');
  at(92, r - 10, 5, 1, '#8a84c4');
  at(94, r - 18, 1, 2, '#ff8f8f');
  at(56, r - 3, 5, 3, '#d98a66');
  at(56, r - 6, 2, 3, '#6fc396');
  at(59, r - 5, 2, 2, '#8fdcae');
  at(66, r - 2, 4, 2, '#b96c4c');
  at(67, r - 4, 2, 2, '#6fc396');

  // 벽과 처마. 왼쪽은 밝게, 오른쪽은 어둡게 모서리를 둔다
  at(BODY.x, r, BODY.w, -r, WALL);
  at(BODY.x, r, 2, -r, '#38326f');
  at(BODY.x + BODY.w - 3, r, 3, -r, '#26215a');
  at(BODY.x - 2, r - 4, BODY.w + 4, 4, '#4a437f');
  at(BODY.x - 2, r - 4, BODY.w + 4, 1, '#5a55a8');
  at(BODY.x - 2, r, BODY.w + 4, 1, '#1f1a45');
  // 벽돌 몇 장
  for (let y = r + 4, k = 0; y < -GROUND_H; y += 6, k++)
    for (let x = BODY.x + 3 + ((k * 13) % 17); x < BODY.x + BODY.w - 8; x += 23)
      at(x, y, 5, 1, k % 2 ? '#38326f' : '#26215a');
  // 1층 위 층을 나누는 띠
  at(BODY.x + 2, -GROUND_H, BODY.w - 5, 2, '#3f3977');

  // 창문
  const drawWindow = (
    s: RoomSlot,
    kind: WindowKind,
    view?: WindowView,
    vx?: number,
  ) => place(g, framedWindow(kind, s.w, s.h, view, vx), s.x - 1, s.y - 1);
  l.neighbors.forEach((s, i) => {
    const lit = neighbors[i];
    if (lit === true) {
      const [kind, view, vx] = LIT_LOOKS[i];
      drawWindow(s, kind, view, vx);
    } else if (lit === false) drawWindow(s, 'off');
    else {
      place(g, blinds(s.w, s.h), s.x, s.y);
      fill(s.x - 1, s.y + s.h, s.w + 2, 1, '#4a437f');
    }
  });
  // 내 창문: 금빛 틀 세 겹과 위의 별. 꺼져도 틀과 별은 그대로다
  const m = l.mine;
  fill(m.x - 3, m.y - 3, m.w + 6, m.h + 6, '#6e5a78');
  fill(m.x - 2, m.y - 2, m.w + 4, m.h + 4, '#a58578');
  fill(m.x - 1, m.y - 1, m.w + 2, m.h + 2, '#e6b878');
  place(g, windowPane(mineLit ? 'mine' : 'off', m.w, m.h), m.x, m.y);
  if (mineLit) blendOn(g, windowView('mine', m.w, m.h, 3), m.x, m.y);
  fill(m.x - 3, m.y + m.h + 3, m.w + 6, 1, '#6b66ba');
  place(g, spark(5), m.x + 5, m.y - 6);

  // 1층: 줄무늬 차양, 불 켜진 문, 번지 판, 벽등, 화단
  at(48, -19, 24, 19, '#1f1a45');
  at(50, -17, 9, 17, '#5a3f7a');
  at(61, -17, 9, 17, '#5a3f7a');
  at(52, -15, 5, 7, '#ffd98a');
  at(63, -15, 5, 7, '#ffd98a');
  at(57, -8, 1, 3, '#ffd27a');
  at(62, -8, 1, 3, '#ffd27a');
  for (let i = 0; i < 28; i++)
    at(46 + i, -23, 1, 4, i % 4 < 2 ? '#ff9aa8' : '#fff1d6');
  at(46, -19, 28, 1, '#c9607a');
  at(76, -16, 6, 8, '#fff1d6');
  for (const y of [-15, -13, -11]) at(78, y, 3, 1, '#4f4695');
  at(80, -14, 1, 1, '#4f4695');
  at(80, -12, 1, 1, '#4f4695');
  for (const x of [41, 77]) {
    at(x, -21, 3, 2, '#ffe7a8');
    at(x + 1, -19, 1, 1, '#8a84c4');
  }
  // 화단: 낮은 돌 화단 위에 둥근 덤불과 꽃
  for (const [x0, x1] of [
    [BODY.x + 3, 44],
    [84, BODY.x + BODY.w - 4],
  ]) {
    at(x0, -3, x1 - x0, 3, '#4a437f');
    at(x0, -3, x1 - x0, 1, '#5a55a8');
    for (let x = x0, k = 0; x + 6 <= x1; x += 6, k++) {
      const dy = k % 2 ? 0 : -1;
      at(x + 1, dy - 7, 4, 1, '#3f8a66');
      at(x, dy - 6, 6, 3, '#3f8a66');
      at(x + 1, dy - 7, 3, 1, '#5fb489');
      at(x + 1, dy - 6, 4, 2, '#5fb489');
      at(x + 2, dy - 6, 1, 1, '#8fdcae');
      if (k % 2 === 0) at(x + 4, dy - 5, 1, 1, '#ffb3c7');
    }
  }

  // 가로등
  at(4, -44, 1, 44, '#8a84c4');
  at(2, -47, 5, 3, '#ffe7a8');
  at(2, -48, 5, 1, '#8a84c4');
  at(2, -44, 5, 1, '#8a84c4');

  // 길: 보도와 연석, 남는 높이는 차도. 차도가 넉넉하면 가운데에 점선을 긋는다
  fill(0, groundY, w, h - groundY, '#3f3977');
  fill(0, groundY, w, 1, '#4a437f');
  for (let x = ((ox % 10) + 10) % 10; x < w; x += 10)
    fill(x, groundY + 1, 1, STREET_MIN - 2, '#37316e');
  fill(0, groundY + STREET_MIN - 1, w, 1, '#5a55a8');
  const roadY = groundY + STREET_MIN,
    roadH = h - roadY;
  fill(0, roadY, w, roadH, ROAD);
  if (roadH >= ROAD_LINE_MIN)
    for (let x = ((ox % 10) + 10) % 10; x < w; x += 10)
      fill(x, roadY + Math.floor(roadH / 2), 6, 1, ROAD_LINE);
  return g;
}
