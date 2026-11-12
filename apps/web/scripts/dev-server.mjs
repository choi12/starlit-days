// wrangler 없이 public/ 을 서빙하고 /api/signup 을 실제 함수 + 메모리 DB 로 돌리는 로컬 개발 서버 (npm run dev)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const WEB =
  process.argv[2] ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[3] || 8788);
const { onRequestPost } = await import(
  pathToFileURL(path.join(WEB, 'functions/api/signup.js')).href
);
const rows = [];
const DB = {
  prepare(sql) {
    return {
      bind: (...a) => ({
        run: async () => {
          if (rows.some((r) => r[0] === a[0]))
            return { success: true, meta: { changes: 0 } };
          rows.push(a);
          return { success: true, meta: { changes: 1 } };
        },
      }),
    };
  },
};
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
};
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (url.pathname === '/api/signup' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const r = await onRequestPost({
        request: new Request(url, {
          method: 'POST',
          headers: req.headers,
          body: Buffer.concat(chunks),
        }),
        env: { DB },
      });
      res.writeHead(r.status, { 'content-type': 'application/json' });
      res.end(await r.text());
      return;
    }
    if (url.pathname === '/__db') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(rows));
      return;
    }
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
