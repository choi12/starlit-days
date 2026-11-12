// 자모 획을 코드로 그려 첫 화면 제목과 앱 이름 로고 SVG를 만드는 도구 (문구를 바꾸면 SYL에 글자를 더하고 node scripts/gen-lettering.mjs 결과를 index.html에 넣는다)
import { fileURLToPath } from 'node:url';

const STROKE = 13;
const LOGO_STROKE = 12;
const INK = 'currentColor';
const GOLD = '#ffd27a';
const FRAME = '#5a3a8c';
const CELL = 102;
const SPACE = 40;
const LINE_GAP = 130;
const SYL_H = 108;
const LINES = ['오늘을 끝낸 밤*', '내 창문에 불이 켜져요+'];

const r = (n) => +n.toFixed(2);
const P = (...a) => a.map((v) => (typeof v === 'number' ? r(v) : v)).join(' ');
const j = (...a) => a.join(' ');
const V = (x, y1, y2) => P('M', x, y1, 'V', y2);
const H = (x1, x2, y) => P('M', x1, y, 'H', x2);

// 자음: (x, y, w, h) 칸 안에 그리는 획
const ieung = (x, y, w, h) =>
  P(
    'M',
    x,
    y + h / 2,
    'a',
    w / 2,
    h / 2,
    0,
    1,
    0,
    w,
    0,
    'a',
    w / 2,
    h / 2,
    0,
    1,
    0,
    -w,
    0,
  );
const nieun = (x, y, w, h) => {
  const c = Math.min(w, h) * 0.3;
  return P('M', x, y, 'V', y + h - c, 'Q', x, y + h, x + c, y + h, 'H', x + w);
};
const rieul = (x, y, w, h) =>
  P('M', x, y, 'H', x + w, 'V', y + h / 2, 'H', x, 'V', y + h, 'H', x + w);
const bieup = (x, y, w, h) => {
  const c = Math.min(w, h) * 0.26;
  return P(
    'M',
    x,
    y,
    'V',
    y + h - c,
    'Q',
    x,
    y + h,
    x + c,
    y + h,
    'H',
    x + w - c,
    'Q',
    x + w,
    y + h,
    x + w,
    y + h - c,
    'V',
    y,
    'M',
    x,
    y + h * 0.46,
    'H',
    x + w,
  );
};
const mieum = (x, y, w, h) => {
  const c = Math.min(w, h) * 0.24;
  return P(
    'M',
    x + c,
    y,
    'H',
    x + w - c,
    'Q',
    x + w,
    y,
    x + w,
    y + c,
    'V',
    y + h - c,
    'Q',
    x + w,
    y + h,
    x + w - c,
    y + h,
    'H',
    x + c,
    'Q',
    x,
    y + h,
    x,
    y + h - c,
    'V',
    y + c,
    'Q',
    x,
    y,
    x + c,
    y,
    'Z',
  );
};
const chieut = (x, y, w, h) => {
  const c = x + w / 2;
  return P(
    'M',
    c,
    y,
    'V',
    y + h * 0.13,
    'M',
    x + w * 0.04,
    y + h * 0.26,
    'H',
    x + w * 0.96,
    'M',
    c,
    y + h * 0.26,
    'Q',
    c - w * 0.06,
    y + h * 0.74,
    x + w * 0.04,
    y + h,
    'M',
    c,
    y + h * 0.58,
    'Q',
    c + w * 0.12,
    y + h * 0.86,
    x + w * 0.96,
    y + h,
  );
};
const jieut = (x, y, w, h) => {
  const c = x + w / 2;
  return P(
    'M',
    x + w * 0.04,
    y,
    'H',
    x + w * 0.96,
    'M',
    c,
    y,
    'Q',
    c - w * 0.06,
    y + h * 0.66,
    x + w * 0.04,
    y + h,
    'M',
    c,
    y + h * 0.42,
    'Q',
    c + w * 0.12,
    y + h * 0.8,
    x + w * 0.96,
    y + h,
  );
};
const kieuk = (x, y, w, h) =>
  P(
    'M',
    x,
    y,
    'H',
    x + w - 6,
    'Q',
    x + w,
    y,
    x + w,
    y + 8,
    'V',
    y + h * 0.56,
    'Q',
    x + w,
    y + h * 0.9,
    x + w * 0.34,
    y + h,
    'M',
    x + w * 0.06,
    y + h * 0.46,
    'H',
    x + w * 0.9,
  );
const tieut = (x, y, w, h) => {
  const c = Math.min(w, h) * 0.24;
  return P(
    'M',
    x + w,
    y,
    'H',
    x + c,
    'Q',
    x,
    y,
    x,
    y + c,
    'V',
    y + h - c,
    'Q',
    x,
    y + h,
    x + c,
    y + h,
    'H',
    x + w,
    'M',
    x,
    y + h / 2,
    'H',
    x + w * 0.9,
  );
};
// 쌍기역에 쓰는 곧은 ㄱ
const giyeok = (x, y, w, h) =>
  P('M', x, y, 'H', x + w - 5, 'Q', x + w, y, x + w, y + 5, 'V', y + h);

// 음절: 100 x 108 칸 안의 획. lit은 불 켜진 창문으로 그리는 ㅁ 자리다.
const SYL = {
  오: { d: j(ieung(26, 6, 48, 48), V(50, 54, 74), H(8, 92, 84)) },
  요: {
    d: j(ieung(26, 6, 48, 48), V(38, 54, 74), V(62, 54, 74), H(8, 92, 84)),
  },
  늘: { d: j(nieun(26, 2, 48, 24), H(8, 92, 46), rieul(26, 62, 48, 44)) },
  을: { d: j(ieung(30, 0, 40, 28), H(8, 92, 46), rieul(26, 62, 48, 44)) },
  끝: {
    d: j(
      giyeok(15, 2, 31, 24),
      giyeok(54, 2, 31, 24),
      H(8, 92, 46),
      tieut(26, 62, 48, 44),
    ),
  },
  낸: {
    d: j(
      nieun(10, 8, 32, 40),
      V(58, 4, 64),
      V(80, 4, 64),
      H(58, 80, 32),
      nieun(22, 76, 58, 28),
    ),
  },
  밤: {
    d: j(
      bieup(10, 8, 36, 42),
      V(66, 4, 64),
      H(66, 86, 32),
      mieum(24, 76, 52, 28),
    ),
  },
  내: {
    d: j(nieun(10, 22, 36, 62), V(62, 8, 100), V(86, 8, 100), H(62, 86, 52)),
  },
  창: {
    d: j(
      chieut(8, 4, 44, 56),
      V(70, 4, 64),
      H(70, 90, 32),
      ieung(32, 74, 36, 30),
    ),
  },
  문: {
    d: j(H(8, 92, 48), V(50, 48, 60), nieun(24, 74, 52, 30)),
    lit: [26, 0, 48, 30],
  },
  에: {
    d: j(ieung(8, 32, 34, 46), H(46, 62, 54), V(62, 8, 100), V(86, 8, 100)),
  },
  불: {
    d: j(
      bieup(28, 0, 44, 32),
      H(8, 92, 50),
      V(50, 50, 61),
      rieul(26, 68, 48, 38),
    ),
  },
  이: { d: j(ieung(14, 28, 46, 52), V(78, 8, 100)) },
  켜: {
    d: j(kieuk(10, 18, 42, 70), V(84, 8, 100), H(64, 84, 38), H(64, 84, 66)),
  },
  져: {
    d: j(jieut(8, 18, 46, 70), V(84, 8, 100), H(64, 84, 38), H(64, 84, 66)),
  },
};

const STAR = 'M24 2l5.6 16.4L46 24l-16.4 5.6L24 46l-5.6-16.4L2 24l16.4-5.6z';
const stroke = (w, color) =>
  `fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

// 불 켜진 창문 ㅁ: 금색 칸 + 창틀
const litWindow = ([x, y, w, h]) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${GOLD}"/><path d="${P('M', x + w / 2, y + 2, 'V', y + h - 2, 'M', x + 2, y + h / 2, 'H', x + w - 2)}" ${stroke(3.6, FRAME)}/>`;

export function title() {
  const unit = (c) =>
    c === ' ' ? SPACE : c === '*' ? 54 : c === '+' ? 0 : CELL;
  const widths = LINES.map((t) => [...t].reduce((a, c) => a + unit(c), 0));
  const W = Math.max(...widths);
  const parts = [];
  LINES.forEach((t, li) => {
    let x = (W - widths[li]) / 2;
    let gold = false;
    for (const c of t) {
      if (c === '*')
        parts.push(
          `<path class="title-star" transform="translate(${r(x + 2)} ${li * LINE_GAP + 60})" d="${STAR}" fill="${GOLD}"/>`,
        );
      if (c === '+')
        parts.push(
          `<path class="title-star title-star--late" transform="translate(${r(x - 8)} ${li * LINE_GAP - 22}) scale(.52)" d="${STAR}" fill="${GOLD}"/>`,
        );
      if (SYL[c]) {
        if (c === '불') gold = true;
        const s = SYL[c];
        parts.push(
          `<g transform="translate(${r(x)} ${li * LINE_GAP})"><path d="${s.d}" ${stroke(STROKE, gold ? GOLD : INK)}/>${s.lit ? litWindow(s.lit) : ''}</g>`,
        );
      }
      x += unit(c);
    }
  });
  const PAD = 26;
  const box = `viewBox="${-PAD} ${-PAD} ${r(W + PAD * 2)} ${LINE_GAP + SYL_H + PAD * 2}" aria-hidden="true" focusable="false"`;
  // 빛은 같은 글자를 흐리게 겹친 층이다. 불투명도만 움직여 휴대폰에서도 가볍다.
  return `<span class="title-art"><svg class="title-art__glow" ${box}><use href="#title-strokes"/></svg><svg class="title-art__main" ${box}><g id="title-strokes">${parts.join('')}</g></svg></span>`;
}

// 로고: 영문 획. i의 점은 별이다.
const LAT = {
  S: { w: 54, d: 'M47 18C40 4 8 4 8 25C8 47 49 41 49 66C49 90 12 90 5 72' },
  t: { w: 36, d: 'M15 18V74Q15 86 28 86H33M3 40H31' },
  a: { w: 54, d: 'M45 62a20 24 0 1 1-40 0a20 24 0 1 1 40 0M45 38V86' },
  r: { w: 36, d: 'M7 38V86M7 56Q13 38 33 40' },
  l: { w: 22, d: 'M8 6V74Q8 86 20 86' },
  i: { w: 22, d: 'M11 40V86', star: [11, 16] },
  D: { w: 66, d: 'M8 8V86H22C72 86 72 8 22 8Z' },
  y: { w: 48, d: 'M4 38L24 84M44 38L20 100Q15 112 4 110' },
  s: { w: 40, d: 'M34 46C28 36 7 36 7 50C7 64 37 58 37 73C37 89 10 89 4 76' },
};
export function logo() {
  let x = 0;
  const parts = [];
  for (const ch of 'Starlit Days') {
    if (ch === ' ') {
      x += 24;
      continue;
    }
    const l = LAT[ch];
    const star = l.star
      ? `<path transform="translate(${l.star[0] - 19} ${l.star[1] - 21}) scale(.8)" d="${STAR}" fill="${GOLD}"/>`
      : '';
    parts.push(
      `<g transform="translate(${x} 0)"><path d="${l.d}" ${stroke(LOGO_STROKE, INK)}/>${star}</g>`,
    );
    x += l.w + 7;
  }
  return `<svg class="logo-art" viewBox="-8 -8 ${x + 8} 130" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(title());
  console.log(logo());
}
