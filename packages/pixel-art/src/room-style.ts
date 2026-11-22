// 앱 회원이 고르는 방 꾸미기(벽 색·벽지 무늬·바닥·러그·커튼)의 형식과 색·한글 이름·값(별)·검사 함수

// 아이템마다 price는 모은 별로 사는 값이다. 꾸미지 않은 방(DEFAULT_ROOM_STYLE)의 아이템은 0(처음부터 가진 것)이고,
// 다른 벽 색·바닥·러그·커튼은 3, 다른 벽지 무늬는 5다

// 벽 한 벌. base가 벽 바탕이고 아이템 색이다. 따로 고르지 않는 벽지 무늬(pattern), 천장 그늘·걸레받이(shade)와
// 그 아래 줄(shadeLight), 문(door 바탕, doorInset 판, doorLight 판 위 빛, doorFrame 틀), 창틀(frame),
// 창턱·별 선반 윗면(trim)과 그 아랫면·받침·커튼 봉(trimDark)이 벽 색을 따른다
export interface RoomWall {
  name: string;
  price: number;
  base: string;
  pattern: string;
  shade: string;
  shadeLight: string;
  door: string;
  doorInset: string;
  doorLight: string;
  doorFrame: string;
  frame: string;
  trim: string;
  trimDark: string;
}

// 벽은 모두 밝은 색이다. 앱이 내 방 위의 상태 표시줄 글자를 어둡게 하고, 상태 표시를 벽 위에 얹는다.
// lilac이 처음 방이라 바꾸면 모든 회원의 방이 달라진다
export const ROOM_WALLS = {
  lilac: {
    name: '연보라',
    price: 0,
    base: '#c4b7e7',
    pattern: '#baaee1',
    shade: '#a497d0',
    shadeLight: '#b4a7dd',
    door: '#d9cff2',
    doorInset: '#cbc0eb',
    doorLight: '#e6dff8',
    doorFrame: '#7c6fb6',
    frame: '#6f62b0',
    trim: '#998cd0',
    trimDark: '#6a5ca8',
  },
  butter: {
    name: '버터',
    price: 3,
    base: '#f2e1ac',
    pattern: '#ebd7a0',
    shade: '#d7bf81',
    shadeLight: '#e6d095',
    door: '#fff8e0',
    doorInset: '#f8e9bb',
    doorLight: '#ffffff',
    doorFrame: '#bb9260',
    frame: '#b3844e',
    trim: '#d7b081',
    trimDark: '#ab7e48',
  },
  mint: {
    name: '민트',
    price: 3,
    base: '#b1e1cf',
    pattern: '#a6d8c4',
    shade: '#8bc3ac',
    shadeLight: '#9dd2bd',
    door: '#d1f3e7',
    doorInset: '#bde7d7',
    doorLight: '#e8fff6',
    doorFrame: '#589f80',
    frame: '#459471',
    trim: '#79bc9f',
    trimDark: '#3f8e6c',
  },
  peach: {
    name: '복숭아',
    price: 3,
    base: '#f5c4b7',
    pattern: '#efbaad',
    shade: '#dca194',
    shadeLight: '#eab2a5',
    door: '#fedfd6',
    doorInset: '#facdc2',
    doorLight: '#fff2ef',
    doorFrame: '#be756a',
    frame: '#b6655d',
    trim: '#da9387',
    trimDark: '#ae6057',
  },
  sky: {
    name: '하늘색',
    price: 3,
    base: '#abd8f3',
    pattern: '#9fd0eb',
    shade: '#82bad9',
    shadeLight: '#96cae7',
    door: '#cfecfe',
    doorInset: '#b8e0f7',
    doorLight: '#ebf7ff',
    doorFrame: '#5794b0',
    frame: '#4289a6',
    trim: '#79b1cc',
    trimDark: '#3d83a0',
  },
  sage: {
    name: '세이지',
    price: 3,
    base: '#c9d7b4',
    pattern: '#c1cea8',
    shade: '#abb88e',
    shadeLight: '#bac8a0',
    door: '#e1ecd2',
    doorInset: '#d2dfbf',
    doorLight: '#f1f9e7',
    doorFrame: '#86925b',
    frame: '#7b8648',
    trim: '#a2af7b',
    trimDark: '#758043',
  },
} satisfies Record<string, RoomWall>;

// 벽지 무늬. 색은 벽의 pattern이다
export const ROOM_PATTERNS = {
  dash: { name: '짧은 선', price: 0 },
  dot: { name: '물방울', price: 5 },
  stripe: { name: '줄무늬', price: 5 },
} satisfies Record<string, { name: string; price: number }>;

// 나무 바닥 한 벌. base가 바닥 바탕이고 아이템 색이다. light는 벽에 붙은 첫 두 줄, line은 널 사이 줄이다.
// 캐릭터가 바닥 앞에 서므로 바탕은 윤곽선(INK)과 대비를 4.5 넘게 둔다
export interface RoomFloor {
  name: string;
  price: number;
  base: string;
  light: string;
  line: string;
}

export const ROOM_FLOORS = {
  oak: {
    name: '오크',
    price: 0,
    base: '#e0bf96',
    light: '#ecd1ad',
    line: '#c7a17a',
  },
  walnut: {
    name: '월넛',
    price: 3,
    base: '#b58764',
    light: '#c0997a',
    line: '#9d6a4b',
  },
  cherry: {
    name: '체리',
    price: 3,
    base: '#d09079',
    light: '#daa38d',
    line: '#b67262',
  },
  gray: {
    name: '회색 나무',
    price: 3,
    base: '#c4bcb6',
    light: '#d3cdc7',
    line: '#a8a09b',
  },
  white: {
    name: '흰 나무',
    price: 3,
    base: '#eee3d3',
    light: '#fdf4e6',
    line: '#d3c5b6',
  },
} satisfies Record<string, RoomFloor>;

// 러그 한 벌. base가 바깥 테두리이고 아이템 색이다. light는 안쪽이다
export interface RoomRug {
  name: string;
  price: number;
  base: string;
  light: string;
}

export const ROOM_RUGS = {
  mint: { name: '민트', price: 0, base: '#86cbbf', light: '#a3dbd1' },
  pink: { name: '분홍', price: 3, base: '#e6a5b8', light: '#f2bccb' },
  yellow: { name: '노랑', price: 3, base: '#eacf83', light: '#f9e2a5' },
  lavender: { name: '라벤더', price: 3, base: '#b1a4dc', light: '#c3b8e7' },
  sky: { name: '하늘색', price: 3, base: '#87c3e7', light: '#a4d4f2' },
  cream: { name: '크림', price: 3, base: '#e6d1b0', light: '#f6e5c9' },
} satisfies Record<string, RoomRug>;

// 커튼 한 벌. base가 커튼 바탕이고 아이템 색이다. dark는 주름 그늘, light는 주름 빛이다
export interface RoomCurtain {
  name: string;
  price: number;
  base: string;
  dark: string;
  light: string;
}

export const ROOM_CURTAINS = {
  pink: {
    name: '분홍',
    price: 0,
    base: '#f2a7c2',
    dark: '#e08fae',
    light: '#f8c2d6',
  },
  yellow: {
    name: '노랑',
    price: 3,
    base: '#f4cc64',
    dark: '#e3b538',
    light: '#ffe19f',
  },
  mint: {
    name: '민트',
    price: 3,
    base: '#70ccae',
    dark: '#4eb997',
    light: '#9ddac2',
  },
  lavender: {
    name: '라벤더',
    price: 3,
    base: '#aa95e8',
    dark: '#967ed9',
    light: '#b9ade9',
  },
  sky: {
    name: '하늘색',
    price: 3,
    base: '#71bfeb',
    dark: '#4faada',
    light: '#99d0ee',
  },
  white: {
    name: '흰색',
    price: 3,
    base: '#f3f0f8',
    dark: '#dddae2',
    light: '#ffffff',
  },
} satisfies Record<string, RoomCurtain>;

export type RoomWallName = keyof typeof ROOM_WALLS;
export type RoomPatternName = keyof typeof ROOM_PATTERNS;
export type RoomFloorName = keyof typeof ROOM_FLOORS;
export type RoomRugName = keyof typeof ROOM_RUGS;
export type RoomCurtainName = keyof typeof ROOM_CURTAINS;

// 회원 한 명의 방 꾸미기. 색은 값이 아니라 아이템 이름으로 둔다(아이템 색을 다듬으면 모두에게 같이 바뀐다)
export interface RoomStyle {
  wall: RoomWallName;
  pattern: RoomPatternName;
  floor: RoomFloorName;
  rug: RoomRugName;
  curtain: RoomCurtainName;
}

// 방 꾸미기의 부분(벽 색·벽지 무늬·바닥·러그·커튼)
export type RoomStylePart = keyof RoomStyle;

// 꾸미지 않은 방. 꾸미기가 생기기 전의 방과 같게 그려진다
export const DEFAULT_ROOM_STYLE: RoomStyle = {
  wall: 'lilac',
  pattern: 'dash',
  floor: 'oak',
  rug: 'mint',
  curtain: 'pink',
};

// 표에 그 이름의 항목이 있는지. Object.hasOwn이라 toString 같은 상속 이름은 없다고 본다
const isKey = <T extends object>(table: T, key: unknown): key is keyof T =>
  typeof key === 'string' && Object.hasOwn(table, key);

// 앱이 보낸 방 꾸미기를 검사해 아는 칸만 담아 돌려준다. 없는 아이템이나 무늬가 있으면 null이다
export function parseRoomStyle(value: unknown): RoomStyle | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (
    !isKey(ROOM_WALLS, v.wall) ||
    !isKey(ROOM_PATTERNS, v.pattern) ||
    !isKey(ROOM_FLOORS, v.floor) ||
    !isKey(ROOM_RUGS, v.rug) ||
    !isKey(ROOM_CURTAINS, v.curtain)
  )
    return null;
  return {
    wall: v.wall,
    pattern: v.pattern,
    floor: v.floor,
    rug: v.rug,
    curtain: v.curtain,
  };
}

// 부분마다 아이템 표
const PART_TABLES: Record<
  RoomStylePart,
  Record<string, { name: string; price: number }>
> = {
  wall: ROOM_WALLS,
  pattern: ROOM_PATTERNS,
  floor: ROOM_FLOORS,
  rug: ROOM_RUGS,
  curtain: ROOM_CURTAINS,
};

// 그 부분 아이템의 값(별 수). 0이면 처음부터 가진 아이템이고, 모르는 부분이나 이름(상속 이름 포함)이면 null이다
export function roomStylePrice(part: string, name: string): number | null {
  if (!isKey(PART_TABLES, part)) return null;
  const table = PART_TABLES[part];
  return isKey(table, name) ? table[name].price : null;
}
