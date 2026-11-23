// wrangler 없이 public/ 을 서빙하는 로컬 개발 서버 (pnpm dev). 신청 폼은 로컬 api(localhost:3000)로 보낸다
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const WEB =
  process.argv[2] ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[3] || 8788);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
};
// 운영(Cloudflare)과 같은 헤더(public/_headers)를 붙여 pnpm run check가 CSP 위반을 콘솔 오류로 잡게 한다.
// 경로 줄(끝의 *는 그 아래 모두) 밑에 들여 쓴 「이름: 값」 줄이 그 경로의 헤더다. 신청·방문은 로컬 api로 가니 CSP의 api 주소만 바꾼다
const rules = [];
const headersFile = await readFile(
  path.join(WEB, 'public', '_headers'),
  'utf8',
);
for (const line of headersFile.split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) continue;
  if (/^\S/.test(line)) {
    rules.push({ path: line.trim(), headers: {} });
    continue;
  }
  const [name, value] = line.trim().split(/: (.*)/);
  rules.at(-1).headers[name] = value.replace(
    'https://api.starlitdays.com',
    'http://localhost:3000',
  );
}
const headersFor = (pathname) =>
  Object.assign(
    {},
    ...rules
      .filter(({ path: p }) =>
        p.endsWith('*') ? pathname.startsWith(p.slice(0, -1)) : pathname === p,
      )
      .map((r) => r.headers),
  );
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let p = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!path.extname(p)) p += '.html';
    try {
      const body = await readFile(path.join(WEB, 'public', p));
      res.writeHead(200, {
        ...headersFor(url.pathname),
        'content-type': TYPES[path.extname(p)] || 'application/octet-stream',
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  })
  .listen(PORT, () => console.log('dev server on', PORT));
