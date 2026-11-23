// @starlit-days/pixel-art의 도트 그림을 symbol로 만들어 index.html의 표시된 자리에 넣는 스크립트 (node scripts/gen-site-art.mjs)
// 로고·아이콘·사람·펫·유리병·키울 물건은 앱이 그리는 함수를 그대로 써서 사이트와 앱 화면의 그림이 같다.
// 한 가지 색 아이콘은 currentColor로 그려 CSS 글자색을 따른다
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AVATAR_PRESETS,
  ROOM_ITEM_KINDS,
  avatarWithPet,
  buttonIcon,
  checkIcon,
  decorateIcon,
  guestbookIcon,
  heart,
  lockIcon,
  logo,
  miniJar,
  moon,
  paths,
  pet,
  plusIcon,
  roomItem,
  star,
  visitIcon,
} from '@starlit-days/pixel-art';

const PUBLIC = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public',
);
// 페이지 스티커의 사람. 사이트의 앱 화면 사진 속 내 캐릭터(강아지 콩이)와 이웃(피부색 1 여자 견본, 토끼 당근이)과 같다
const ME = {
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
  pet: 'dog',
};
// 펫을 골라 보는 칸의 순서(앱 꾸미기 화면과 같다)
const PETS = ['cat', 'dog', 'bear', 'rabbit'];
const NEIGHBOR = {
  ...AVATAR_PRESETS.f.find((a) => a.skin === 'tone1'),
  pet: 'rabbit',
};

const symbol = (id, g) =>
  `    <symbol id="${id}" viewBox="0 0 ${g[0].length} ${g.length}" shape-rendering="crispEdges">${paths(g)}</symbol>`;
const MONO = 'currentColor';
// 약속의 「안 만들게요」 표시. 앱에는 엑스 아이콘이 없어 사이트에서만 그린다(7×7 대각선)
const cross = () =>
  Array.from({ length: 7 }, (_, y) =>
    Array.from({ length: 7 }, (_, x) => (x === y || x === 6 - y ? MONO : null)),
  );
const SYMBOLS = [
  '<!-- 도트 로고(앱 로그인 화면과 같다) -->',
  symbol('logo', logo()),
  '<!-- 아이콘: 앱 하단 탭·버튼·화면에 쓰는 도트 아이콘 -->',
  ...['person', 'block', 'mail'].map((n) =>
    symbol(`ic-${n}`, buttonIcon(n, MONO)),
  ),
  symbol('ic-check', checkIcon(MONO)),
  symbol('ic-plus', plusIcon(MONO)),
  symbol('ic-cross', cross()),
  symbol('ic-decorate', decorateIcon()),
  symbol('ic-guestbook', guestbookIcon()),
  symbol('ic-visit', visitIcon()),
  symbol('ic-lock', lockIcon()),
  symbol('ic-heart', heart()),
  symbol('ic-jar', miniJar()),
  symbol('star', star()),
  '<!-- 사람과 펫 -->',
  // 내 캐릭터와 펫 넷(사이트에서 펫을 골라 보는 칸과 첫 화면 스티커)
  ...PETS.flatMap((k) => [
    symbol(`pal-me-${k}`, avatarWithPet({ ...ME, pet: k })),
    symbol(`pet-${k}`, pet(k)),
  ]),
  symbol('pal-neighbor', avatarWithPet(NEIGHBOR)),
  '<!-- 달 스티커 -->',
  symbol('moon', moon()),
  '<!-- 키울 물건 다섯 가지가 자라는 단계(그날 끝낸 날 1·7·14·30일). 4단계가 다 자란 모습이다 -->',
  ...ROOM_ITEM_KINDS.flatMap((k) =>
    [1, 2, 3, 4].map((stage) =>
      symbol(`grow-${k}-${stage}`, roomItem(k, stage)),
    ),
  ),
]
  .map((line) => (line.startsWith('<!--') ? `    ${line}` : line))
  .join('\n');

// 표시 사이를 새 내용으로 바꾼다
const between = (text, name, open, close, body) => {
  const a = text.indexOf(open(name)),
    b = text.indexOf(close(name));
  if (a < 0 || b < 0) throw new Error(`표시를 찾지 못했어요: ${name}`);
  return `${text.slice(0, a + open(name).length)}\n${body}\n${text.slice(b)}`;
};
const htmlOpen = (n) => `<!-- pixel-art:${n} -->`,
  htmlClose = (n) => `<!-- /pixel-art:${n} -->`;

const indexPath = path.join(PUBLIC, 'index.html');
const html = between(
  await readFile(indexPath, 'utf8'),
  'symbols',
  htmlOpen,
  (n) => `    ${htmlClose(n)}`,
  SYMBOLS,
);
await writeFile(indexPath, html);
console.log('symbols', SYMBOLS.length, 'bytes');
