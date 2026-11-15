// @starlit-days/pixel-art의 도트 그림을 symbol과 CSS 변수로 만들어 index.html과 styles.css의 표시된 자리에 넣는 스크립트 (node scripts/gen-site-art.mjs)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  JAR_H,
  JAR_W,
  LOOKS,
  blank,
  jar,
  moon,
  paths,
  pet,
  pixelSvg,
  place,
  pot,
  room,
  spark,
  star,
  tower,
  wallTile,
  windowPane,
  windowView,
  withPet,
} from '@starlit-days/pixel-art';

const PUBLIC = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public',
);
// 페이지에 나오는 사람. 바꾸려면 LOOKS의 다른 모습 이름을 적는다
const MAIN = 'look2',
  SECOND = 'look1';
// 유리병 안 별 [크기, x, y]. 체험의 별 3개는 유리병이 빈 채로 시작해 하나씩 나타난다
const JAR_STARS = [
  [8, 3, 19],
  [8, 11, 15],
  [5, 5, 12],
  [5, 13, 9],
  [3, 10, 9],
];
const STAGE_STARS = [
  [8, 3, 19],
  [8, 11, 15],
  [8, 4, 9],
];

const petOf = (key) => pet(LOOKS[key].pet);
const symbol = (id, g) =>
  `    <symbol id="${id}" viewBox="0 0 ${g[0].length} ${g.length}" shape-rendering="crispEdges">${paths(g)}</symbol>`;
const SYMBOLS = [
  '<!-- 사람과 펫 -->',
  symbol('pal-s', withPet(MAIN, petOf(MAIN))),
  symbol('pal-b', withPet(SECOND, petOf(SECOND))),
  symbol('pet-face', pet('rabbit').slice(3)),
  '<!-- 별과 달 스티커 -->',
  symbol('star', star()),
  symbol('moon', moon()),
  '<!-- 별 유리병: 어떤 할 일이든 끝내면 별이 하나 들어간다 -->',
  symbol('jar', jar(JAR_STARS)),
  '<!-- 화분 4단계 -->',
  ...[0, 1, 2, 3].map((s) => symbol(`pot-${s + 1}`, pot(s))),
  '<!-- 내 방: 해야만 생기는 물건이 놓인 방 -->',
  symbol('art-room', room(MAIN, petOf(MAIN))),
  '<!-- 이웃 건물(정지 그림) -->',
  symbol('tower', tower()),
]
  .map((line) => (line.startsWith('<!--') ? `    ${line}` : line))
  .join('\n');

// 별이 나타날 때 CSS transform을 쓰므로 transform 속성 대신 칸 좌표로 자리를 잡는다
const starAt = ([size, x, y]) => {
  const g = blank(JAR_W, JAR_H);
  place(g, spark(size), x, y);
  return paths(g);
};
const STAGE_JAR = `          <svg class="stage__jar" viewBox="0 0 ${JAR_W} ${JAR_H}" shape-rendering="crispEdges" data-jar>${paths(jar())}${STAGE_STARS.map((s) => `<g class="jar-star">${starAt(s)}</g>`).join('')}</svg>`;

// 창문은 JS가 켜고 끄므로 상태마다 CSS 변수로 둔다
const W = 12,
  H = 15;
const stretched = (g) =>
  pixelSvg(g, 'preserveAspectRatio="none"')
    .replace(/<rect[^>]*>/g, '')
    .replace('</svg>', `${paths(g)}</svg>`);
const dataUri = (g) =>
  `url("data:image/svg+xml,${stretched(g).replace(/"/g, "'").replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const VARS = {
  '--win-off': windowPane('off', W, H),
  '--win-on': windowPane('on', W, H),
  '--win-cream': windowPane('cream', W, H),
  '--win-lamp': windowPane('lamp', W, H),
  '--win-mine': windowPane('mine', W, H),
  '--view-curtain': windowView('curtain', W, H),
  '--view-person': windowView('person', W, H),
  '--view-cat': windowView('cat', W, H),
  '--view-plant': windowView('plant', W, H, 3),
  '--view-mine': windowView('mine', W, H, 1),
  '--wall-tile': wallTile(),
};
const CSS = `:root {\n${Object.entries(VARS)
  .map(([k, g]) => `  ${k}: ${dataUri(g)};`)
  .join('\n')}\n}`;

// 표시 사이를 새 내용으로 바꾼다
const between = (text, name, open, close, body) => {
  const a = text.indexOf(open(name)),
    b = text.indexOf(close(name));
  if (a < 0 || b < 0) throw new Error(`표시를 찾지 못했어요: ${name}`);
  return `${text.slice(0, a + open(name).length)}\n${body}\n${text.slice(b)}`;
};
const htmlOpen = (n) => `<!-- pixel-art:${n} -->`,
  htmlClose = (n) => `<!-- /pixel-art:${n} -->`;
const cssOpen = (n) => `/* pixel-art:${n} */`,
  cssClose = (n) => `/* /pixel-art:${n} */`;

const indexPath = path.join(PUBLIC, 'index.html');
let html = await readFile(indexPath, 'utf8');
html = between(
  html,
  'symbols',
  htmlOpen,
  (n) => `    ${htmlClose(n)}`,
  SYMBOLS,
);
html = between(
  html,
  'stage-jar',
  htmlOpen,
  (n) => `          ${htmlClose(n)}`,
  STAGE_JAR,
);
await writeFile(indexPath, html);

const cssPath = path.join(PUBLIC, 'styles.css');
await writeFile(
  cssPath,
  between(await readFile(cssPath, 'utf8'), 'windows', cssOpen, cssClose, CSS),
);
console.log(
  'symbols',
  SYMBOLS.length,
  'stage jar',
  STAGE_JAR.length,
  'css',
  CSS.length,
  'bytes',
);
