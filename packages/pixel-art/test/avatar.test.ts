// 회원 모습의 처음 모습이 예시 모습과 맞고, 색 견본의 밝기 순서가 맞고, 모든 몸·모양이 빠진 색 없이 그려지며, 검사 함수가 틀린 모습과 펫 이름을 거르는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOTTOM_COLORS,
  COLORS,
  DEFAULT_AVATARS,
  INK,
  PET_KINDS,
  SHOES_NAMES,
  SKINS,
  WARDROBE,
  avatarPerson,
  avatarWithPet,
  colorPaths,
  normalizeName,
  parseAvatar,
  AVATAR_PRESETS,
  randomAvatar,
  randomPreset,
  besidePet,
  person,
  pet,
  withSex,
  type Avatar,
  type Expression,
  type Sex,
  type ShoesName,
  type SkinTone,
} from '../src/index.ts';

const MISSING = '#f0f';
const SEXES: Sex[] = ['m', 'f'];
const SHOES = Object.keys(SHOES_NAMES) as ShoesName[];

// 사이트 예시 모습 look1(남자)·look2(여자)를 회원 모습으로 적은 것
const LOOK1: Avatar = {
  sex: 'm',
  skin: 'tone2',
  hair: 'short',
  hairColor: 'plum',
  top: 'hoodie',
  topColor: 'cream',
  bottom: 'pants',
  bottomColor: 'indigo',
  shoes: 'sneakers',
  shoesColor: 'white',
  pet: 'cat',
};
const LOOK2: Avatar = {
  sex: 'f',
  skin: 'tone3',
  hair: 'long',
  hairColor: 'brown',
  top: 'knit',
  topColor: 'yellow',
  bottom: 'skirt',
  bottomColor: 'purple',
  shoes: 'sneakers',
  shoesColor: 'mauve',
  pet: 'dog',
};

test('회원 모습은 같은 모습의 사이트 예시 look1·look2와 칸까지 같다', () => {
  assert.deepEqual(avatarPerson(LOOK1), person('look1'));
  assert.deepEqual(avatarPerson(LOOK2), person('look2'));
});

test('내 모습 옆의 펫은 예시 모습 옆에 세운 펫(besidePet)과 같은 자리에 선다', () => {
  assert.deepEqual(
    avatarWithPet(LOOK1),
    besidePet(person('look1'), pet('cat')),
  );
  assert.deepEqual(
    avatarWithPet(LOOK2),
    besidePet(person('look2'), pet('dog')),
  );
});

test('프리셋과 주사위 모습은 모두 검사를 통과하고 그 몸이며, 프리셋은 몸마다 8가지로 겹치지 않는다', () => {
  for (const sex of SEXES) {
    assert.equal(AVATAR_PRESETS[sex].length, 8);
    assert.equal(
      new Set(AVATAR_PRESETS[sex].map((a) => JSON.stringify(a))).size,
      8,
    );
    for (const a of AVATAR_PRESETS[sex]) {
      assert.deepEqual(parseAvatar(a), a);
      assert.equal(a.sex, sex);
    }
    // 정해진 수로 부위마다 고른 모습도 검사를 통과한다
    for (const n of [0, 0.31, 0.62, 0.99]) {
      const a = randomAvatar(sex, () => n);
      assert.deepEqual(parseAvatar(a), a, `${sex} ${n}`);
      assert.equal(a.sex, sex);
    }
  }
  // 첫 수는 몸, 다음 수는 프리셋을 고른다
  const seq = [0.9, 0.2];
  assert.deepEqual(
    randomPreset(() => seq.shift()!),
    AVATAR_PRESETS.f[1],
  );
});

test('몸마다 처음 골라 두는 모습은 검사를 통과하고 그 몸이다', () => {
  for (const sex of SEXES) {
    assert.deepEqual(parseAvatar(DEFAULT_AVATARS[sex]), DEFAULT_AVATARS[sex]);
    assert.equal(DEFAULT_AVATARS[sex].sex, sex);
  }
});

// #rrggbb 색의 상대 휘도(WCAG 2.2의 relative luminance)
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test('피부색 견본은 모두 같은 글자를 칠하고, 그늘이 바탕보다 어둡고, 밝은 피부부터 차례로 어두워진다', () => {
  const tones = Object.values(SKINS).map(({ pal }) => pal);
  tones.forEach((pal, i) => {
    assert.deepEqual(Object.keys(pal).sort(), ['S', 'b', 's'], `${i}`);
    assert.ok(luminance(pal.S) < luminance(pal.s), `${i}`);
    if (i > 0) assert.ok(luminance(pal.s) < luminance(tones[i - 1].s), `${i}`);
  });
});

test('색 견본은 밝은 결, 바탕, 그늘 순서로 어두워진다', () => {
  for (const [key, c] of Object.entries(COLORS)) {
    for (const hex of [c.light, c.base, c.dark, c.accent])
      assert.match(hex, /^#[0-9a-f]{6}$/, key);
    assert.ok(luminance(c.light) > luminance(c.base), `${key} light`);
    assert.ok(luminance(c.base) > luminance(c.dark), `${key} dark`);
  }
});

test('몸마다 고를 수 있는 머리·상의·하의·신발의 모든 조합이 빠진 색 없이 그려진다', () => {
  for (const sex of SEXES) {
    const { hair, top, bottom } = WARDROBE[sex];
    for (const h of hair)
      for (const t of top)
        for (const b of bottom)
          for (const shoes of SHOES) {
            const g = avatarPerson({
              ...DEFAULT_AVATARS[sex],
              hair: h,
              top: t,
              bottom: b,
              shoes,
            });
            assert.ok(
              g.flat().every((c) => c !== MISSING),
              `${sex} ${h} ${t} ${b} ${shoes}`,
            );
          }
  }
});

test('고개를 돌리면 얼굴 줄의 눈·볼·입만 옮겨지고 머리 모양·윤곽·옷은 그대로다', () => {
  const expressions: Expression[] = ['default', 'happy', 'calm', 'blink'];
  // 눈·입 색(PERSON_FACE_PAL)
  const marks = new Set([INK, '#ffffff', '#b4564f', '#e8857e']);
  const inkAt = (g: (string | null)[][], y: number) =>
    g[y].flatMap((c, x) => (c === INK && x >= 6 && x <= 17 ? [x] : []));
  for (const sex of SEXES)
    for (const hair of WARDROBE[sex].hair)
      for (const skin of Object.keys(SKINS) as SkinTone[])
        for (const e of expressions) {
          const a: Avatar = { ...DEFAULT_AVATARS[sex], hair, skin };
          const { s, b } = SKINS[skin].pal;
          const g = avatarPerson(a, e);
          // 속눈썹 윗줄부터 입 줄까지(여자는 머리와 얼굴이 2줄 아래다)
          const [top, bottom] = sex === 'f' ? [11, 15] : [9, 13];
          for (const turn of [-1, 1] as const) {
            const t = avatarPerson(a, e, turn);
            const at = `${sex} ${hair} ${skin} ${e} ${turn}`;
            t.forEach((row, y) =>
              row.forEach((c, x) => {
                if (c === g[y][x]) return;
                assert.ok(
                  y >= top && y <= bottom,
                  `${at} ${x},${y}: 얼굴 줄 밖`,
                );
                for (const v of [c, g[y][x]])
                  assert.ok(
                    v === s || v === b || marks.has(v ?? ''),
                    `${at} ${x},${y}: 피부·생김새가 아닌 ${v}`,
                  );
              }),
            );
            // 기본 눈의 아랫줄은 turn칸 옆으로 옮겨진다
            if (e === 'default') {
              const eyeRow = sex === 'f' ? 13 : 11;
              assert.deepEqual(
                inkAt(t, eyeRow),
                inkAt(g, eyeRow).map((x) => x + turn),
                `${at}: 눈`,
              );
            }
          }
        }
});

test('고개를 돌리면 여자의 속눈썹도 눈과 같이 옮겨진다', () => {
  // 앞머리가 속눈썹을 가리지 않는 긴 머리(예시 look2)로 본다
  const a = LOOK2;
  const inkAt = (g: (string | null)[][], y: number) =>
    g[y].flatMap((c, x) => (c === INK && x >= 6 && x <= 17 ? [x] : []));
  const g = avatarPerson(a);
  for (const turn of [-1, 1] as const) {
    const t = avatarPerson(a, 'default', turn);
    for (const y of [11, 12, 13])
      assert.deepEqual(
        inkAt(t, y),
        inkAt(g, y).map((x) => x + turn),
        `${turn} ${y}줄`,
      );
  }
});

test('여자 웃는 눈에는 바깥 속눈썹이 없고, 기본 눈에는 있다', () => {
  // 얼굴을 2줄 내린 여자 눈의 바깥 끝 칸
  const happy = avatarPerson(LOOK2, 'happy');
  assert.notEqual(happy[13][6], INK);
  assert.notEqual(happy[13][17], INK);
  const plain = avatarPerson(LOOK2);
  assert.equal(plain[12][7], INK);
  assert.equal(plain[12][16], INK);
});

test('하의 색에는 윤곽선과 거의 같은 색이 없다', () => {
  // 대비가 1.5보다 낮으면 다리 사이 2칸 윤곽선과 섞여 두 다리가 구분되지 않는다
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const [key, c] of Object.entries(BOTTOM_COLORS)) {
    assert.ok(contrast(c.base, INK) >= 1.5, key);
    assert.ok(luminance(c.light) > luminance(c.base), `${key} light`);
    assert.ok(luminance(c.base) > luminance(c.dark), `${key} dark`);
  }
  assert.deepEqual(
    Object.keys(COLORS).filter((key) => !Object.hasOwn(BOTTOM_COLORS, key)),
    ['plum'],
  );
  // 검정은 하의에서만 윤곽선보다 살짝 밝다
  assert.notEqual(BOTTOM_COLORS.black.base, COLORS.black.base);
  const pants = avatarPerson({ ...DEFAULT_AVATARS.m, bottomColor: 'black' });
  assert.equal(pants[26][9], BOTTOM_COLORS.black.base);
});

test('긴 치마는 신발 윗줄을 덮고 발끝만 보인다', () => {
  const shoes = COLORS.red;
  const longSkirt = avatarPerson({
    ...LOOK2,
    bottom: 'longSkirt',
    shoesColor: 'red',
  });
  const skirt = COLORS[LOOK2.bottomColor];
  assert.ok([skirt.base, skirt.dark].includes(longSkirt[28][9]!));
  assert.equal(longSkirt[29][9], shoes.dark);
  const pants = avatarPerson({
    ...LOOK2,
    bottom: 'pantsF',
    shoesColor: 'red',
  });
  assert.equal(pants[28][9], shoes.base);
});

test('몸을 바꾸면 모양만 그 몸의 기본 모양이 되고 피부·색·펫은 그대로다', () => {
  const chosen: Avatar = {
    ...DEFAULT_AVATARS.m,
    skin: 'tone4',
    hair: 'afro',
    topColor: 'mint',
    pet: 'rabbit',
  };
  assert.deepEqual(withSex(chosen, 'f'), {
    ...chosen,
    sex: 'f',
    hair: DEFAULT_AVATARS.f.hair,
    top: DEFAULT_AVATARS.f.top,
    bottom: DEFAULT_AVATARS.f.bottom,
  });
  assert.equal(withSex(chosen, 'm'), chosen);
});

test('parseAvatar는 맞는 모습에서 아는 칸만 돌려준다', () => {
  assert.deepEqual(
    parseAvatar({ ...DEFAULT_AVATARS.f, extra: 1 }),
    DEFAULT_AVATARS.f,
  );
  assert.deepEqual(parseAvatar(DEFAULT_AVATARS.m), DEFAULT_AVATARS.m);
});

test('parseAvatar는 몸에 맞지 않는 모양, 없는 견본, 빠진 칸, 상속 이름을 거른다', () => {
  const m = DEFAULT_AVATARS.m;
  for (const value of [
    null,
    'avatar',
    [],
    {},
    { ...m, sex: 'x' },
    { ...m, hair: 'long' }, // 여자 머리
    { ...m, top: 'knit' },
    { ...m, bottom: 'skirt' },
    { ...m, skin: 'tone9' },
    { ...m, hairColor: '#000000' },
    { ...m, topColor: 'toString' },
    { ...m, bottomColor: undefined },
    { ...m, bottomColor: 'plum' }, // 하의에서 뺀 색
    { ...m, shoesColor: 1 },
    { ...m, shoes: 'heels' },
    { ...m, shoes: undefined },
    { ...m, pet: 'dragon' },
    { ...m, pet: 'constructor' },
  ])
    assert.equal(parseAvatar(value), null, JSON.stringify(value));
});

test('normalizeName은 한글·영문·숫자 1~8자 이름을 NFC로 모으고 공백을 맞춘다', () => {
  for (const [value, name] of [
    ['나비', '나비'],
    ['  나비  ', '나비'],
    ['큰  나비', '큰 나비'],
    ['Coco 2', 'Coco 2'],
    ['ㅋㅋ', 'ㅋㅋ'],
    ['가나다라마바사아', '가나다라마바사아'],
    ['나비'.normalize('NFD'), '나비'], // 맥에서 붙여 넣은 풀어 쓴 한글
    ['나\u3000비', '나 비'], // 전각 공백
  ])
    assert.equal(normalizeName(value), name, JSON.stringify(value));
});

test('normalizeName은 빈 이름, 9자 이상, 이모지·기호, 보이지 않는 글자를 거른다', () => {
  for (const value of [
    '',
    '   ',
    '가나다라마바사아자',
    '나비🐱',
    '나비!',
    '나_비',
    '\u3164', // 한글 채움 문자
    '나\u200b비', // 폭 없는 공백
    '\u202e나비', // 방향을 뒤집는 글자
    'ｃｏｃｏ', // 전각 영문
  ])
    assert.equal(normalizeName(value), null, JSON.stringify(value));
});

test('펫 기본 이름은 이름 규칙에 맞는다', () => {
  for (const { name } of Object.values(PET_KINDS))
    assert.equal(normalizeName(name), name);
});

test('colorPaths는 색마다 경로 하나를 만든다', () => {
  assert.deepEqual(
    colorPaths([
      ['#aaa', '#aaa', null, '#bbb'],
      ['#aaa', null, null, null],
    ]),
    [
      { fill: '#aaa', d: 'M0 0h2v1h-2zM0 1h1v1h-1z' },
      { fill: '#bbb', d: 'M3 0h1v1h-1z' },
    ],
  );
});
