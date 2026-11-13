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
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let p = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!path.extname(p)) p += '.html';
    try {
      const body = await readFile(path.join(WEB, 'public', p));
      res.writeHead(200, {
        'content-type': TYPES[path.extname(p)] || 'application/octet-stream',
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  })
  .listen(PORT, () => console.log('dev server on', PORT));
