// seed.mjs로 채운 DB에 api를 띄워 주요 요청의 응답 시간(서버 안에서 inject로 부른 시간)과 요청마다 오래 걸린 쿼리를 잰다
// 쓰는 법: apps/api에서 pnpm build 뒤 DB_PORT=<성능용 DB 포트> PERF_ROOT_PASSWORD=<root 비밀번호> node --env-file-if-exists=.env scripts/perf/bench.mjs [결과 JSON 파일]
// 쿼리 시간은 MySQL performance_schema의 문장 요약(digest)에서 읽는다
import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { NodeAdapter } from '@nestjs/platform-node';
import mysql from 'mysql2/promise';
import { nodeAdapterOptions, setupApp } from '../../dist/app-setup.js';
import { AppModule } from '../../dist/app.module.js';
import {
  ADMIN_NAME,
  ADMIN_TOKEN,
  HEAVY,
  memberToken,
  TYPICAL,
} from './members.mjs';

const RUNS = Number(process.env.PERF_RUNS ?? 50);
const WARMUP = 5;
const DAY_MS = 24 * 60 * 60_000;
const SCHEMA = process.env.DB_NAME;

// performance_schema를 읽고 비우는 root 연결. 기본 데이터베이스를 두지 않아 이 연결의 문장은 요약에서 빠진다
const root = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: 'root',
  password: process.env.PERF_ROOT_PASSWORD,
  timezone: 'Z',
});
const [admins] = await root.query(
  `SELECT id FROM \`${SCHEMA}\`.admins WHERE name = ?`,
  [ADMIN_NAME],
);
if (admins.length === 0) {
  console.error('seed.mjs로 채운 DB가 아니라 재지 않는다');
  process.exit(1);
}
// 관리자 세션은 15분 쓰지 않으면 끝나서 재기 전에 새로 쓴 것으로 한다
await root.query(
  `UPDATE \`${SCHEMA}\`.admin_sessions SET created_at = ?, last_seen_at = ?`,
  [new Date(), new Date()],
);

const app = await NestFactory.create(
  AppModule,
  new NodeAdapter(nodeAdapterOptions),
  { logger: ['error', 'warn'] },
);
setupApp(app);
await app.init();

// 요청마다 다른 클라이언트 IP(RFC 2544 측정용 198.18.0.0/15)를 써서 IP당 요청 제한에 걸리지 않게 한다
let client = 0;
function call(method, url, { as, admin = false } = {}) {
  client++;
  return app.inject({
    method,
    url,
    headers: admin
      ? { cookie: `__Host-admin_session=${ADMIN_TOKEN}` }
      : { authorization: `Bearer ${memberToken(as)}` },
    remoteAddress: `198.18.${client >> 8}.${client & 255}`,
  });
}

async function json(method, url, options) {
  const res = await call(method, url, options);
  if (res.statusCode >= 300) throw new Error(`${url} ${res.statusCode}`);
  return res.json();
}

const percentile = (sorted, p) =>
  sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];

const results = [];
// request를 WARMUP번 부른 뒤 RUNS번 재고, 잰 동안의 문장 요약에서 시간이 가장 많이 든 문장 셋을 남긴다
async function measure(name, request) {
  for (let i = 0; i < WARMUP; i++) await request();
  await root.query(
    'TRUNCATE TABLE performance_schema.events_statements_summary_by_digest',
  );
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const start = process.hrtime.bigint();
    const res = await request();
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
    if (res.statusCode >= 300) throw new Error(`${name}: ${res.statusCode}`);
  }
  const [digests] = await root.query(
    `SELECT DIGEST_TEXT AS text, COUNT_STAR AS count,
       SUM_TIMER_WAIT / 1e9 AS totalMs, AVG_TIMER_WAIT / 1e9 AS avgMs,
       SUM_ROWS_EXAMINED / COUNT_STAR AS rowsExamined
     FROM performance_schema.events_statements_summary_by_digest
     WHERE SCHEMA_NAME = ? ORDER BY SUM_TIMER_WAIT DESC`,
    [SCHEMA],
  );
  times.sort((a, b) => a - b);
  // 요약의 시간이 넘친 값(2^64 피코초 가까이)으로 나온 문장이 있어서(2026-11-23 MySQL 8.4.11, 이웃 후보 번호 뽑기)
  // 하루가 넘는 값은 알 수 없음(null)으로 두고 맨 앞에 둔다
  const valid = (ms) => (ms < DAY_MS ? ms : null);
  const statements = digests
    .map((d) => ({
      text: d.text,
      perRequest: Number(d.count) / RUNS,
      avgMs: valid(Number(d.avgMs)),
      totalMs: valid(Number(d.totalMs)),
      rowsExamined: Number(d.rowsExamined),
    }))
    .sort((a, b) => (b.totalMs ?? Infinity) - (a.totalMs ?? Infinity));
  const result = {
    name,
    p50: percentile(times, 0.5),
    p95: percentile(times, 0.95),
    max: times.at(-1),
    queries: statements.reduce((sum, s) => sum + s.perRequest, 0),
    top: statements.slice(0, 3),
  };
  results.push(result);
  const top = result.top[0];
  console.log(
    `${name.padEnd(34)} p50 ${result.p50.toFixed(1).padStart(7)}ms  p95 ${result.p95.toFixed(1).padStart(7)}ms  쿼리 ${result.queries.toFixed(1).padStart(4)}개  가장 오래: ${top.avgMs?.toFixed(2) ?? '?'}ms·${Math.round(top.rowsExamined)}줄 ${top.text.slice(0, 70)}`,
  );
}

// 보통 회원의 오늘과 오늘 일정이 있는 반복 할 일 하나
const day = await json('GET', '/todos', { as: TYPICAL });
const todo = day.todos.find((t) => t.weekdays !== null);
const heavyDay = await json('GET', '/todos', { as: HEAVY });
const heavyTodo = heavyDay.todos.find((t) => t.weekdays !== null);
// 이웃 바꾸기를 잰 뒤 되돌릴 보통 회원의 이웃(0번 칸이 3년 쓴 회원)
const [neighbors] = await root.query(
  `SELECT user_id, slot, neighbor_id, created_at FROM \`${SCHEMA}\`.user_neighbors WHERE user_id = ?`,
  [TYPICAL],
);

await measure('GET /me', () => call('GET', '/me', { as: TYPICAL }));
await measure('GET /me/room', () => call('GET', '/me/room', { as: TYPICAL }));
await measure('GET /me/room (3년)', () =>
  call('GET', '/me/room', { as: HEAVY }),
);
await measure('GET /todos', () => call('GET', '/todos', { as: TYPICAL }));
await measure('GET /todos (3년)', () => call('GET', '/todos', { as: HEAVY }));
await measure('PUT 체크', async () => {
  await call('DELETE', `/todos/${todo.id}/completions/${day.today}`, {
    as: TYPICAL,
  });
  return call('PUT', `/todos/${todo.id}/completions/${day.today}`, {
    as: TYPICAL,
  });
});
await measure('PUT 체크 (3년)', async () => {
  await call('DELETE', `/todos/${heavyTodo.id}/completions/${heavyDay.today}`, {
    as: HEAVY,
  });
  return call('PUT', `/todos/${heavyTodo.id}/completions/${heavyDay.today}`, {
    as: HEAVY,
  });
});
await measure('GET /me/neighbors', () =>
  call('GET', '/me/neighbors', { as: TYPICAL }),
);
await measure('POST 이웃 방 구경', () =>
  call('POST', '/me/neighbors/1/visits', { as: TYPICAL }),
);
await measure('POST 이웃 방 구경 (3년)', () =>
  call('POST', '/me/neighbors/0/visits', { as: TYPICAL }),
);
await measure('GET 이웃 방명록', () =>
  call('GET', '/me/neighbors/1/guestbook', { as: TYPICAL }),
);
await measure('GET /me/news', () => call('GET', '/me/news', { as: TYPICAL }));
await measure('GET /me/guestbook', () =>
  call('GET', '/me/guestbook', { as: TYPICAL }),
);
await measure('GET /me/friends', () =>
  call('GET', '/me/friends', { as: TYPICAL }),
);
await measure('GET /handles/:handle', () =>
  call(
    'GET',
    `/handles/user_${(TYPICAL + 10).toString(16).padStart(10, '0')}`,
    {
      as: TYPICAL,
    },
  ),
);
await measure('GET /admin/users 첫 쪽', () =>
  call('GET', '/admin/users?page=1', { admin: true }),
);
await measure('GET /admin/users 마지막 쪽', () =>
  call('GET', '/admin/users?page=2001', { admin: true }),
);
// 이웃 바꾸기는 이웃을 바꾸므로 마지막에 재고 되돌린다
await measure('POST /me/neighbors/refresh', () =>
  call('POST', '/me/neighbors/refresh', { as: TYPICAL }),
);
await root.query(`DELETE FROM \`${SCHEMA}\`.user_neighbors WHERE user_id = ?`, [
  TYPICAL,
]);
await root.query(
  `INSERT INTO \`${SCHEMA}\`.user_neighbors (user_id, slot, neighbor_id, created_at) VALUES ?`,
  [neighbors.map((n) => [n.user_id, n.slot, n.neighbor_id, n.created_at])],
);

await app.close();
await root.end();
if (process.argv[2]) {
  await writeFile(process.argv[2], JSON.stringify(results, null, 2));
}
