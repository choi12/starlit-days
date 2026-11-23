// 웹 빌드가 쓰는 글꼴 조각과 CSS(public/web-fonts.css)를 만든다. 프리텐다드는 공식 동적 부분 집합(public/fonts/pretendard-1.3.9)을
// 그대로 쓰고, 갈무리는 같은 글자 묶음(scripts/web-fonts/pretendard-ranges.json)으로 assets/fonts의 TTF를 나눈다.
// 브라우저는 화면에 나온 글자가 든 조각만 받는다. 갈무리 TTF나 글자 묶음을 바꾸면 다시 돌려 결과를 커밋한다.
// 소개 사이트(apps/web/public)에도 같은 파일을 둔다(같은 내용이라 git에는 한 번만 저장된다).
// node scripts/web-fonts.mjs
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import subsetFont from 'subset-font';

const root = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');
const sitePublicDir = path.resolve(root, '../web/public');
const pretendardDir = 'fonts/pretendard-1.3.9';
const galmuriDir = 'fonts/galmuri-2.40.3';

// 가족 이름은 src/ui/styles.ts의 fonts와 같다
const pretendard = [
  { family: 'Pretendard', weight: 400, file: 'Pretendard-Regular' },
  { family: 'Pretendard', weight: 700, file: 'Pretendard-Bold' },
];
const galmuri = [
  { family: 'Galmuri11-Bold', file: 'Galmuri11-Bold' },
  { family: 'Galmuri14', file: 'Galmuri14' },
  { family: 'Galmuri11', file: 'Galmuri11' },
];

// 'U+20-22, U+27' → [[0x20, 0x22], [0x27, 0x27]]
export function parseRange(range) {
  return range.split(',').map((part) => {
    const [start, end = start] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(start, 16), parseInt(end, 16)];
  });
}

// 이어지는 코드 포인트를 묶어 unicode-range 값으로 쓴다
export function formatRange(codePoints) {
  const sorted = [...codePoints].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    const hex = (n) => n.toString(16);
    parts.push(
      i === j ? `U+${hex(sorted[i])}` : `U+${hex(sorted[i])}-${hex(sorted[j])}`,
    );
    i = j;
  }
  return parts.join(', ');
}

// TTF의 cmap 표(형식 4·12)에서 글꼴이 그리는 코드 포인트를 모은다
export function cmapCodePoints(font) {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const tables = view.getUint16(4);
  let cmap = -1;
  for (let i = 0; i < tables; i++) {
    const record = 12 + i * 16;
    if (font.toString('latin1', record, record + 4) === 'cmap')
      cmap = view.getUint32(record + 8);
  }
  if (cmap < 0) throw new Error('cmap 표가 없다');
  const codePoints = new Set();
  const subtables = view.getUint16(cmap + 2);
  for (let i = 0; i < subtables; i++) {
    const offset = cmap + view.getUint32(cmap + 4 + i * 8 + 4);
    const format = view.getUint16(offset);
    if (format === 4) {
      const segments = view.getUint16(offset + 6) / 2;
      const ends = offset + 14;
      const starts = ends + segments * 2 + 2;
      const deltas = starts + segments * 2;
      const rangeOffsets = deltas + segments * 2;
      for (let s = 0; s < segments; s++) {
        const end = view.getUint16(ends + s * 2);
        const start = view.getUint16(starts + s * 2);
        const delta = view.getInt16(deltas + s * 2);
        const rangeOffset = view.getUint16(rangeOffsets + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph;
          if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
          else {
            const at = rangeOffsets + s * 2 + rangeOffset + (c - start) * 2;
            glyph = view.getUint16(at);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) codePoints.add(c);
        }
      }
    } else if (format === 12) {
      const groups = view.getUint32(offset + 12);
      for (let g = 0; g < groups; g++) {
        const at = offset + 16 + g * 12;
        const start = view.getUint32(at);
        const end = view.getUint32(at + 4);
        const glyph = view.getUint32(at + 8);
        for (let c = start; c <= end; c++)
          if (glyph + (c - start) !== 0) codePoints.add(c);
      }
    }
  }
  return codePoints;
}

const face = ({ family, weight = 400, url, range }) =>
  `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(${url}) format('woff2');unicode-range:${range}}`;

async function main() {
  const { ranges } = JSON.parse(
    await readFile(
      path.join(root, 'scripts/web-fonts/pretendard-ranges.json'),
      'utf8',
    ),
  );
  const rules = [];
  for (const { family, weight, file } of pretendard)
    ranges.forEach((range, i) =>
      rules.push(
        face({
          family,
          weight,
          url: `/${pretendardDir}/${file}.subset.${i}.woff2`,
          range,
        }),
      ),
    );

  const out = path.join(publicDir, galmuriDir);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await copyFile(
    path.join(root, 'assets/fonts/Galmuri14-LICENSE.txt'),
    path.join(out, 'LICENSE.txt'),
  );
  let bytes = 0;
  let files = 0;
  for (const { family, file } of galmuri) {
    const font = await readFile(path.join(root, `assets/fonts/${file}.ttf`));
    const covered = cmapCodePoints(font);
    for (const [i, range] of ranges.entries()) {
      const codePoints = [];
      for (const [start, end] of parseRange(range))
        for (let c = start; c <= end; c++)
          if (covered.has(c)) codePoints.push(c);
      if (codePoints.length === 0) continue;
      // 저작권(0)·라이선스(13·14) 이름도 남긴다
      const woff2 = await subsetFont(
        font,
        String.fromCodePoint(...codePoints),
        {
          targetFormat: 'woff2',
          preserveNameIds: [0, 13, 14],
        },
      );
      const hash = createHash('sha256').update(woff2).digest('hex').slice(0, 8);
      const name = `${file}.${i}.${hash}.woff2`;
      await writeFile(path.join(out, name), woff2);
      bytes += woff2.length;
      files += 1;
      rules.push(
        face({
          family,
          url: `/${galmuriDir}/${name}`,
          range: formatRange(codePoints),
        }),
      );
    }
  }
  await writeFile(
    path.join(publicDir, 'web-fonts.css'),
    `/* scripts/web-fonts.mjs가 만든다. 손으로 고치지 않는다 */\n${rules.join('\n')}\n`,
  );
  for (const dir of [pretendardDir, galmuriDir]) {
    await rm(path.join(sitePublicDir, dir), { recursive: true, force: true });
    await cp(path.join(publicDir, dir), path.join(sitePublicDir, dir), {
      recursive: true,
    });
  }
  await copyFile(
    path.join(publicDir, 'web-fonts.css'),
    path.join(sitePublicDir, 'web-fonts.css'),
  );
  console.log(
    `갈무리 조각 ${files}개 ${Math.round(bytes / 1024)}KB, @font-face ${rules.length}개(앱 웹과 사이트)`,
  );
}

if (import.meta.main) await main();
