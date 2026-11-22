// 앱 회원이 고르는 나·펫 모습의 형식과 피부색·공용 색 견본·한글 이름·검사 함수
import {
  PET_KINDS,
  WARDROBE,
  besidePet,
  personOf,
  pet,
  type BottomName,
  type Expression,
  type Turn,
  type Grid,
  type HairName,
  type Palette,
  type PetKind,
  type Sex,
  type ShoesName,
  type TopName,
} from './pixel-art.ts';

// 피부색 견본 하나. pal은 칸 데이터의 글자를 색으로 바꾸고, name은 화면 읽기 프로그램이 읽는 이름이다
export interface Swatch {
  name: string;
  pal: Palette;
}

// 밝은 피부부터 어두운 피부까지 8단계다. s가 바탕, S가 그늘, b가 볼이다.
// 2·3단계는 예시 모습 look1·look2의 피부라 바꾸면 사이트의 사람과 처음 모습이 달라진다
export const SKINS = {
  tone1: {
    name: '피부색 1',
    pal: { s: '#fde5d2', S: '#f0c4a8', b: '#ffaa98' },
  },
  tone2: {
    name: '피부색 2',
    pal: { s: '#ffdcc2', S: '#f2b999', b: '#ffa893' },
  },
  tone3: {
    name: '피부색 3',
    pal: { s: '#f7cda8', S: '#e3a980', b: '#ffa893' },
  },
  tone4: {
    name: '피부색 4',
    pal: { s: '#e8b58c', S: '#cc9470', b: '#e8916f' },
  },
  tone5: {
    name: '피부색 5',
    pal: { s: '#c88e66', S: '#a9714e', b: '#d9805f' },
  },
  tone6: {
    name: '피부색 6',
    pal: { s: '#a8714c', S: '#8a5a3a', b: '#c06a4f' },
  },
  tone7: {
    name: '피부색 7',
    pal: { s: '#8a5638', S: '#6e4229', b: '#a8573f' },
  },
  tone8: {
    name: '피부색 8',
    pal: { s: '#6b3f28', S: '#53301e', b: '#8c4632' },
  },
} satisfies Record<string, Swatch>;

// 머리·상의·하의·신발이 같이 쓰는 색 견본 하나. 머리는 base(h)와 light(밝은 결 H)를,
// 옷·신발은 base(T·P·F)와 dark(그늘 t·p·f)를 쓴다. accent(y)는 상의 장식(후드 끈·옷깃 등)과
// 머리끈·카고 바지·조거의 장식이라 상의 색을 따른다. name은 화면 읽기 프로그램이 읽는 이름이다
export interface Color {
  name: string;
  light: string;
  base: string;
  dark: string;
  accent: string;
}

// 무채색, 머리에 흔한 노랑·갈색 계열, 빨강·보라 계열, 파랑·초록 계열 순서다(390px 폭에서 한 줄 6개).
// cream·yellow·indigo·purple·white·mauve·plum·brown은 예시 모습 look1·look2의 색이라 바꾸면 사이트의 사람과 처음 모습이 달라진다
export const COLORS = {
  white: {
    name: '흰색',
    light: '#ffffff',
    base: '#f7f4ff',
    dark: '#c9c3e0',
    accent: '#8a93b8',
  },
  cream: {
    name: '크림',
    light: '#fffaf0',
    base: '#fff1d6',
    dark: '#e6cfa8',
    accent: '#ffc65c',
  },
  beige: {
    name: '베이지',
    light: '#f5e8cf',
    base: '#e9d6b3',
    dark: '#c9b28d',
    accent: '#8a5434',
  },
  gray: {
    name: '회색',
    light: '#c4c2d0',
    base: '#a3a1b3',
    dark: '#7e7c90',
    accent: '#f7f4ff',
  },
  charcoal: {
    name: '짙은 회색',
    light: '#56627a',
    base: '#3f4a5c',
    dark: '#2e3746',
    accent: '#fff1d6',
  },
  black: {
    name: '검정',
    light: '#3b3344',
    base: '#1f1a24',
    dark: '#120e16',
    accent: '#fff1d6',
  },
  yellow: {
    name: '노랑',
    light: '#ffe3a3',
    base: '#ffd27a',
    dark: '#e9ab45',
    accent: '#ffc65c',
  },
  caramel: {
    name: '연갈색',
    light: '#e0ac78',
    base: '#c48a56',
    dark: '#a06c3e',
    accent: '#fff1d6',
  },
  brown: {
    name: '갈색',
    light: '#b27a4f',
    base: '#8a5434',
    dark: '#6b3f25',
    accent: '#ffd27a',
  },
  darkBrown: {
    name: '진갈색',
    light: '#8d5f3c',
    base: '#6b4226',
    dark: '#4f2f1a',
    accent: '#ffd27a',
  },
  ginger: {
    name: '적갈색',
    light: '#d67a4a',
    base: '#b5562e',
    dark: '#8f4021',
    accent: '#fff1d6',
  },
  orange: {
    name: '주황',
    light: '#f8bd84',
    base: '#f4a259',
    dark: '#d9843f',
    accent: '#fff1d6',
  },
  red: {
    name: '빨강',
    light: '#e8806a',
    base: '#d9593f',
    dark: '#a83f2c',
    accent: '#fff1d6',
  },
  pink: {
    name: '분홍',
    light: '#ffd0dc',
    base: '#ffb3c7',
    dark: '#e58aa3',
    accent: '#fff6e0',
  },
  mauve: {
    name: '자주',
    light: '#b98aab',
    base: '#9a6a8c',
    dark: '#6f4a66',
    accent: '#ffd27a',
  },
  lavender: {
    name: '라벤더',
    light: '#bdb4f0',
    base: '#9b8fe0',
    dark: '#7a6ec4',
    accent: '#ffd27a',
  },
  purple: {
    name: '보라',
    light: '#9a80cc',
    base: '#7a5fb0',
    dark: '#5d4690',
    accent: '#ffd27a',
  },
  plum: {
    name: '자두색',
    light: '#5c4670',
    base: '#3a2a45',
    dark: '#2a1e33',
    accent: '#ffc65c',
  },
  indigo: {
    name: '남색',
    light: '#6f66b5',
    base: '#4f4695',
    dark: '#3b3478',
    accent: '#fff1d6',
  },
  denim: {
    name: '청색',
    light: '#7f9fd0',
    base: '#5b7fb5',
    dark: '#446397',
    accent: '#fff1d6',
  },
  sky: {
    name: '하늘색',
    light: '#b3e0ff',
    base: '#8fd0ff',
    dark: '#66a8dd',
    accent: '#fff6e0',
  },
  mint: {
    name: '민트',
    light: '#b5ead6',
    base: '#8fdcc0',
    dark: '#66bd9f',
    accent: '#fff6e0',
  },
  green: {
    name: '초록',
    light: '#8fcf8a',
    base: '#66b06a',
    dark: '#4a8f52',
    accent: '#fff1d6',
  },
  olive: {
    name: '올리브',
    light: '#9aae7a',
    base: '#7a8f5c',
    dark: '#5f7246',
    accent: '#fff1d6',
  },
} satisfies Record<string, Color>;

export type SkinTone = keyof typeof SKINS;
export type ColorName = keyof typeof COLORS;

// 하의는 윤곽선(INK)과 거의 같은 색을 쓰지 않는다. 다리 사이 2칸 윤곽선과 섞여 두 다리가 구분되지 않는다.
// 그래서 자두색(대비 1.16)은 빼고, 검정(1.12)은 윤곽선보다 살짝 밝은 검정(1.57)으로 바꿔 둔다
export type BottomColorName = Exclude<ColorName, 'plum'>;
export const BOTTOM_COLORS = {
  ...Object.fromEntries(
    Object.entries(COLORS).filter(([key]) => key !== 'plum'),
  ),
  black: {
    name: '검정',
    light: '#5c5866',
    base: '#46424f',
    dark: '#34313c',
    accent: '#fff1d6',
  },
} as Record<BottomColorName, Color>;

export const SEX_NAMES = { m: '남자', f: '여자' } satisfies Record<Sex, string>;

export const HAIR_NAMES = {
  short: '짧은 앞머리',
  curly: '곱슬',
  sidepart: '가르마',
  crop: '삐죽 짧은 머리',
  mash: '덮은 머리',
  wave: '펌',
  slick: '넘긴 머리',
  undercut: '투블럭',
  longM: '중단발',
  buzz: '아주 짧은 머리',
  afro: '큰 곱슬',
  manbun: '묶은 머리',
  long: '긴 머리',
  bob: '단발',
  ponytail: '포니테일',
  bun: '올림머리',
  twintail: '양갈래',
  wavy: '웨이브',
  braid: '땋은 머리',
  pixie: '숏컷',
  hime: '일자 앞머리',
  sidebang: '옆 앞머리',
  spacebuns: '양쪽 올림머리',
  shortwave: '짧은 웨이브',
  halfup: '반묶음',
  afroF: '꽃핀 곱슬',
} satisfies Record<HairName, string>;

export const TOP_NAMES = {
  hoodie: '후드',
  tee: '티셔츠',
  shirt: '셔츠',
  sweat: '맨투맨',
  jacket: '재킷',
  padding: '패딩',
  polo: '폴로',
  knit: '니트',
  blouse: '블라우스',
  teeF: '티셔츠',
  hoodieF: '후드',
  cardigan: '가디건',
  sailor: '세일러',
  overall: '멜빵',
} satisfies Record<TopName, string>;

export const BOTTOM_NAMES = {
  pants: '바지',
  shorts: '반바지',
  cargo: '카고 바지',
  jogger: '조거',
  skirt: '치마',
  shortsF: '반바지',
  pantsF: '바지',
  longSkirt: '긴 치마',
} satisfies Record<BottomName, string>;

// 신발은 두 몸이 같은 종류를 고른다
export const SHOES_NAMES = {
  sneakers: '운동화',
  loafers: '구두',
  slippers: '슬리퍼',
} satisfies Record<ShoesName, string>;

// 회원 한 명의 나·펫 모습. 색은 값이 아니라 견본 이름으로 둔다(견본 색을 다듬으면 모두에게 같이 바뀐다)
export interface Avatar {
  sex: Sex;
  skin: SkinTone;
  hair: HairName;
  hairColor: ColorName;
  top: TopName;
  topColor: ColorName;
  bottom: BottomName;
  bottomColor: BottomColorName;
  shoes: ShoesName;
  shoesColor: ColorName;
  pet: PetKind;
}

// 몸마다 처음 골라 두는 모습. 보라 미리보기 상자 위에서 머리·옷이 또렷한 밝은 조합이다(남자 민트 맨투맨, 여자 분홍 가디건)
export const DEFAULT_AVATARS = {
  m: {
    sex: 'm',
    skin: 'tone3',
    hair: 'mash',
    hairColor: 'brown',
    top: 'sweat',
    topColor: 'mint',
    bottom: 'jogger',
    bottomColor: 'charcoal',
    shoes: 'sneakers',
    shoesColor: 'white',
    pet: 'dog',
  },
  f: {
    sex: 'f',
    skin: 'tone2',
    hair: 'bob',
    hairColor: 'darkBrown',
    top: 'cardigan',
    topColor: 'pink',
    bottom: 'longSkirt',
    bottomColor: 'cream',
    shoes: 'loafers',
    shoesColor: 'brown',
    pet: 'rabbit',
  },
} satisfies Record<Sex, Avatar>;

// 처음 꾸미기 화면을 열 때 무작위로 하나를 골라 두는 몸마다의 모습 8가지. 보라 미리보기 상자 위에서 머리·옷이 또렷한 조합이다
const sneakers = { shoes: 'sneakers', shoesColor: 'white' } as const;
export const AVATAR_PRESETS: Record<Sex, readonly Avatar[]> = {
  m: [
    DEFAULT_AVATARS.m,
    {
      sex: 'm',
      skin: 'tone2',
      hair: 'sidepart',
      hairColor: 'darkBrown',
      top: 'shirt',
      topColor: 'sky',
      bottom: 'pants',
      bottomColor: 'beige',
      shoes: 'loafers',
      shoesColor: 'brown',
      pet: 'cat',
    },
    {
      sex: 'm',
      skin: 'tone4',
      hair: 'curly',
      hairColor: 'black',
      top: 'hoodie',
      topColor: 'yellow',
      bottom: 'cargo',
      bottomColor: 'olive',
      ...sneakers,
      pet: 'bear',
    },
    {
      sex: 'm',
      skin: 'tone1',
      hair: 'crop',
      hairColor: 'caramel',
      top: 'tee',
      topColor: 'pink',
      bottom: 'shorts',
      bottomColor: 'denim',
      ...sneakers,
      pet: 'rabbit',
    },
    {
      sex: 'm',
      skin: 'tone2',
      hair: 'wave',
      hairColor: 'plum',
      top: 'polo',
      topColor: 'lavender',
      bottom: 'pants',
      bottomColor: 'charcoal',
      shoes: 'loafers',
      shoesColor: 'black',
      pet: 'cat',
    },
    {
      sex: 'm',
      skin: 'tone3',
      hair: 'short',
      hairColor: 'darkBrown',
      top: 'jacket',
      topColor: 'denim',
      bottom: 'pants',
      bottomColor: 'black',
      ...sneakers,
      pet: 'dog',
    },
    {
      sex: 'm',
      skin: 'tone5',
      hair: 'buzz',
      hairColor: 'black',
      top: 'sweat',
      topColor: 'orange',
      bottom: 'jogger',
      bottomColor: 'gray',
      ...sneakers,
      pet: 'bear',
    },
    {
      sex: 'm',
      skin: 'tone2',
      hair: 'undercut',
      hairColor: 'brown',
      top: 'padding',
      topColor: 'cream',
      bottom: 'cargo',
      bottomColor: 'indigo',
      ...sneakers,
      pet: 'rabbit',
    },
  ],
  f: [
    DEFAULT_AVATARS.f,
    {
      sex: 'f',
      skin: 'tone1',
      hair: 'ponytail',
      hairColor: 'caramel',
      top: 'hoodieF',
      topColor: 'lavender',
      bottom: 'pantsF',
      bottomColor: 'denim',
      ...sneakers,
      pet: 'cat',
    },
    {
      sex: 'f',
      skin: 'tone3',
      hair: 'wavy',
      hairColor: 'plum',
      top: 'blouse',
      topColor: 'cream',
      bottom: 'skirt',
      bottomColor: 'indigo',
      shoes: 'loafers',
      shoesColor: 'black',
      pet: 'cat',
    },
    {
      sex: 'f',
      skin: 'tone2',
      hair: 'bun',
      hairColor: 'brown',
      top: 'sailor',
      topColor: 'sky',
      bottom: 'skirt',
      bottomColor: 'indigo',
      ...sneakers,
      pet: 'dog',
    },
    {
      sex: 'f',
      skin: 'tone4',
      hair: 'twintail',
      hairColor: 'black',
      top: 'overall',
      topColor: 'mint',
      bottom: 'pantsF',
      bottomColor: 'cream',
      shoes: 'sneakers',
      shoesColor: 'pink',
      pet: 'rabbit',
    },
    {
      sex: 'f',
      skin: 'tone2',
      hair: 'halfup',
      hairColor: 'ginger',
      top: 'teeF',
      topColor: 'mint',
      bottom: 'longSkirt',
      bottomColor: 'beige',
      ...sneakers,
      pet: 'dog',
    },
    {
      sex: 'f',
      skin: 'tone6',
      hair: 'afroF',
      hairColor: 'darkBrown',
      top: 'knit',
      topColor: 'orange',
      bottom: 'pantsF',
      bottomColor: 'beige',
      ...sneakers,
      pet: 'bear',
    },
    {
      sex: 'f',
      skin: 'tone3',
      hair: 'pixie',
      hairColor: 'brown',
      top: 'blouse',
      topColor: 'sky',
      bottom: 'skirt',
      bottomColor: 'cream',
      shoes: 'loafers',
      shoesColor: 'brown',
      pet: 'cat',
    },
  ],
};

// random은 [0, 1) 사이 수를 준다(테스트는 정해진 수를 넘긴다)
const pick = <T>(list: readonly T[], random: () => number): T =>
  list[Math.floor(random() * list.length)];

// 처음 꾸미기 화면의 모습: 몸을 무작위로 고르고 그 몸의 프리셋 하나
export function randomPreset(random: () => number = Math.random): Avatar {
  return pick(AVATAR_PRESETS[pick(['m', 'f'] as const, random)], random);
}

// 주사위: 몸은 두고 피부·머리·옷·신발·색·펫을 부위마다 무작위로 고른다
export function randomAvatar(
  sex: Sex,
  random: () => number = Math.random,
): Avatar {
  const wardrobe = WARDROBE[sex];
  return {
    sex,
    skin: pick(Object.keys(SKINS) as SkinTone[], random),
    hair: pick(wardrobe.hair as readonly HairName[], random),
    hairColor: pick(Object.keys(COLORS) as ColorName[], random),
    top: pick(wardrobe.top as readonly TopName[], random),
    topColor: pick(Object.keys(COLORS) as ColorName[], random),
    bottom: pick(wardrobe.bottom as readonly BottomName[], random),
    bottomColor: pick(Object.keys(BOTTOM_COLORS) as BottomColorName[], random),
    shoes: pick(Object.keys(SHOES_NAMES) as ShoesName[], random),
    shoesColor: pick(Object.keys(COLORS) as ColorName[], random),
    pet: pick(Object.keys(PET_KINDS) as PetKind[], random),
  };
}

// 몸을 바꾸면 머리·상의·하의 모양만 그 몸의 기본 모양으로 바꾸고 피부·색·펫은 둔다(모양은 몸마다 다르다)
export function withSex(avatar: Avatar, sex: Sex): Avatar {
  if (avatar.sex === sex) return avatar;
  const { hair, top, bottom } = DEFAULT_AVATARS[sex];
  return { ...avatar, sex, hair, top, bottom };
}

export function avatarPalette(a: Avatar): Palette {
  const hair = COLORS[a.hairColor],
    top = COLORS[a.topColor],
    bottom = BOTTOM_COLORS[a.bottomColor],
    shoesColor = COLORS[a.shoesColor];
  return {
    ...SKINS[a.skin].pal,
    h: hair.base,
    H: hair.light,
    T: top.base,
    t: top.dark,
    y: top.accent,
    P: bottom.base,
    p: bottom.dark,
    F: shoesColor.base,
    f: shoesColor.dark,
  };
}

export const avatarPerson = (a: Avatar, e?: Expression, turn?: Turn): Grid =>
  personOf(
    {
      sex: a.sex,
      hair: a.hair,
      top: a.top,
      bottom: a.bottom,
      shoes: a.shoes,
      pal: avatarPalette(a),
    },
    e,
    turn,
  );

// 내 모습 옆에 펫을 세운 그림. 꾸미기 화면 미리보기와 홈에 쓴다
export const avatarWithPet = (a: Avatar, e?: Expression): Grid =>
  besidePet(avatarPerson(a, e), pet(a.pet));

// 표에 그 이름의 항목이 있는지. Object.hasOwn이라 toString 같은 상속 이름은 없다고 본다
const isKey = <T extends object>(table: T, key: unknown): key is keyof T =>
  typeof key === 'string' && Object.hasOwn(table, key);
const isOneOf = <T extends string>(
  list: readonly T[],
  key: unknown,
): key is T => (list as readonly unknown[]).includes(key);

// 앱이 보낸 모습을 검사해 아는 칸만 담아 돌려준다. 몸에 맞지 않는 머리·옷이나 없는 견본이 있으면 null이다
export function parseAvatar(value: unknown): Avatar | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.sex !== 'm' && v.sex !== 'f') return null;
  const wardrobe = WARDROBE[v.sex];
  if (
    !isKey(SKINS, v.skin) ||
    !isOneOf<HairName>(wardrobe.hair, v.hair) ||
    !isKey(COLORS, v.hairColor) ||
    !isOneOf<TopName>(wardrobe.top, v.top) ||
    !isKey(COLORS, v.topColor) ||
    !isOneOf<BottomName>(wardrobe.bottom, v.bottom) ||
    !isKey(BOTTOM_COLORS, v.bottomColor) ||
    !isKey(SHOES_NAMES, v.shoes) ||
    !isKey(COLORS, v.shoesColor) ||
    !isKey(PET_KINDS, v.pet)
  )
    return null;
  return {
    sex: v.sex,
    skin: v.skin,
    hair: v.hair,
    hairColor: v.hairColor,
    top: v.top,
    topColor: v.topColor,
    bottom: v.bottom,
    bottomColor: v.bottomColor,
    shoes: v.shoes,
    shoesColor: v.shoesColor,
    pet: v.pet,
  };
}

// 펫 이름과 닉네임의 최대 글자 수. 말풍선 펫 이름표(갈무리11 12dp)가 좁은 화면에서도 한 줄이다
export const NAME_MAX_LENGTH = 8;

// 펫 이름과 닉네임에 쓸 수 있는 글자. 한글 자모·완성형, 영문, 숫자, 띄어쓰기로 모두 갈무리11·14에 있다.
// 자모는 ㄱ~ㅣ(U+3131~3163)까지만 받는다(바로 뒤의 한글 채움 문자 U+3164는 보이지 않는다)
const NAME = /^[ㄱ-ㅣ가-힣A-Za-z0-9 ]+$/;

// 회원이 쓴 펫 이름·닉네임을 맞춰(NFC로 모으고, 앞뒤 공백을 지우고, 가운데 공백은 하나로) 돌려준다. 규칙에 맞지 않으면 null이다
export function normalizeName(value: string): string | null {
  const name = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  return name.length <= NAME_MAX_LENGTH && NAME.test(name) ? name : null;
}
