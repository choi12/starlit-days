// 앱 웹 빌드의 글자 파일(JS·글꼴·HTML 등) 옆에 미리 압축한 .br·.gz를 만든다. 체험판 이미지의 Caddy가 브라우저에 맞는 것을
// 골라 주어 작은 서버가 요청마다 압축하지 않는다. node scripts/precompress.mjs <웹 빌드 폴더>
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error('웹 빌드 폴더를 넘긴다');
  process.exit(1);
}

// PNG 같은 이미지는 이미 압축돼 있어 줄지 않는다
const COMPRESSIBLE = new Set([
  '.html',
  '.js',
  '.json',
  '.css',
  '.svg',
  '.ttf',
  '.otf',
]);

let before = 0;
let after = 0;
for (const entry of await readdir(dir, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile() || !COMPRESSIBLE.has(path.extname(entry.name))) continue;
  const file = path.join(entry.parentPath, entry.name);
  const data = await readFile(file);
  const br = brotliCompressSync(data, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    },
  });
  await writeFile(`${file}.br`, br);
  await writeFile(`${file}.gz`, gzipSync(data, { level: 9 }));
  before += data.length;
  after += br.length;
}
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);
console.log(`미리 압축: ${mb(before)}MB → br ${mb(after)}MB`);
