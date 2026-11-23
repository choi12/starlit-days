// 성능을 재려고 마이그레이션만 돌린 빈 MySQL에 회원 10만 명(계속 쓰는 회원 1만 명)과 그 기록을 넣는다
// 쓰는 법: apps/api에서 pnpm build 뒤 DB_PORT=<성능용 DB 포트> PERF_ROOT_PASSWORD=<root 비밀번호> node --env-file-if-exists=.env scripts/perf/seed.mjs
// 회원이 한 명이라도 있는 DB(개발 DB 등)에는 넣지 않고 멈춘다. 난수는 씨앗을 고정해 다시 넣어도 같은 데이터가 된다
import { AVATAR_PRESETS, ROOM_ITEM_KINDS } from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
import mysql from 'mysql2/promise';
import { hashToken } from '../../dist/common/tokens.js';
import { addDays, isoWeekday, toWeekdayBits } from '../../dist/todos/days.js';
import {
  ADMIN_NAME,
  ADMIN_TOKEN,
  HEAVY,
  isActive,
  isIncomplete,
  memberToken,
  TYPICAL,
} from './members.mjs';

const DAY_MS = 24 * 60 * 60_000;
const EVERY_DAY = toWeekdayBits([1, 2, 3, 4, 5, 6, 7]);
const MON_WED_FRI = toWeekdayBits([1, 3, 5]);
const SEOUL = 9 * 60 * 60_000;
const NEIGHBORS = 19;
const BATCH = 4000;
const LINES = [
  '오늘도 화이팅!',
  '방이 예뻐요',
  '놀러 왔어요',
  '같이 힘내요',
  '물 마시기 성공!',
];

// 씨앗을 고정한 [0, 1) 난수(mulberry32)
let state = 20261123;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (list) => list[Math.floor(random() * list.length)];
// list에서 서로 다른 n개
function sample(list, n) {
  const copy = [...list];
  for (let i = 0; i < n; i++) {
    const j = int(i, copy.length - 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

const now = new Date();
const today = new Date(now.getTime() + SEOUL).toISOString().slice(0, 10);
// 서울 시각 hour시(24를 넘으면 다음 날)의 그날
const at = (date, hour) =>
  new Date(Date.parse(`${date}T00:00:00Z`) - SEOUL + hour * 60 * 60_000);

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: 'root',
  password: process.env.PERF_ROOT_PASSWORD,
  database: process.env.DB_NAME,
  timezone: 'Z',
});
const [[{ members }]] = await db.query('SELECT COUNT(*) AS members FROM users');
if (members !== 0) {
  console.error(`회원이 ${members}명 있는 DB라 넣지 않는다`);
  process.exit(1);
}
await db.query('SET SESSION foreign_key_checks = 0');
await db.query('SET SESSION sql_log_bin = 0');

// 줄을 모아 여러 줄 INSERT 하나로 넣는다
const counts = new Map();
function table(name, columns) {
  const rows = [];
  counts.set(name, 0);
  const flush = async () => {
    if (rows.length === 0) return;
    const sql = `INSERT INTO \`${name}\` (${columns.map((c) => `\`${c}\``).join(', ')}) VALUES ?`;
    await db.query(sql, [rows.splice(0)]);
  };
  return {
    async add(row) {
      rows.push(row);
      counts.set(name, counts.get(name) + 1);
      if (rows.length >= BATCH) await flush();
    },
    flush,
  };
}

const users = table('users', [
  'id',
  'created_at',
  'age_confirmed_at',
  'last_login_at',
  'day_start_hour',
  'time_zone',
  'last_completed_at',
  'nickname',
  'room_key',
  'handle',
]);
const avatars = table('user_avatars', [
  'user_id',
  'sex',
  'skin',
  'hair',
  'hair_color',
  'top',
  'top_color',
  'bottom',
  'bottom_color',
  'shoes',
  'shoes_color',
  'pet',
  'created_at',
  'updated_at',
]);
const agreements = table('user_rule_agreements', [
  'user_id',
  'version',
  'agreed_at',
]);
const styles = table('user_room_styles', [
  'user_id',
  'wall',
  'pattern',
  'floor',
  'rug',
  'curtain',
  'created_at',
  'updated_at',
]);
const sessions = table('user_sessions', [
  'token_hash',
  'user_id',
  'created_at',
]);
const todos = table('todos', [
  'id',
  'user_id',
  'title',
  'date',
  'weekdays',
  'created_at',
  'updated_at',
  'deleted_at',
  'item_kind',
  'item_slot',
]);
const completions = table('todo_completions', [
  'todo_id',
  'date',
  'completed_at',
  'same_day',
]);

let todoId = 0;
// 할 일 하나와 date부터 end까지(둘 다 포함) 일정이 있는 날에 rate 비율로 끝낸 기록을 넣고, 마지막으로 끝낸 때를 돌려준다.
// deleted면 end날 밤에 지운 할 일이다
async function todo(
  userId,
  { date, weekdays, kind, slot, end, rate, deleted },
) {
  const id = ++todoId;
  const created = at(date, 8);
  await todos.add([
    id,
    userId,
    weekdays === null ? '책 10쪽 읽기' : '물 한 잔 마시기',
    date,
    weekdays,
    created,
    created,
    deleted ? at(end, 23) : null,
    kind,
    slot,
  ]);
  let last = null;
  for (let day = date; day <= end; day = addDays(day, 1)) {
    if (weekdays !== null && !(weekdays & (1 << (isoWeekday(day) - 1))))
      continue;
    if (random() >= rate) continue;
    // 열에 하나는 다음 날 체크한 지난 날 체크다
    const sameDay = rate === 1 || random() < 0.9;
    const completed = sameDay ? at(day, int(7, 23)) : at(day, 24 + int(8, 12));
    if (completed > now) continue;
    await completions.add([id, day, completed, sameDay ? 1 : 0]);
    if (!last || completed > last) last = completed;
  }
  return last;
}

// 회원과 가입 단계, 할 일·끝낸 기록
for (let id = 1; id <= HEAVY; id++) {
  const active = isActive(id);
  const joinedDaysAgo =
    id === HEAVY ? 3 * 365 : id === TYPICAL ? 180 : int(1, 365);
  const joined = addDays(today, -joinedDaysAgo);
  const created = at(joined, int(8, 22));
  const incomplete = isIncomplete(id);
  let lastCompleted = null;
  if (!incomplete) {
    const avatar = pick(AVATAR_PRESETS[random() < 0.5 ? 'm' : 'f']);
    await avatars.add([
      id,
      avatar.sex,
      avatar.skin,
      avatar.hair,
      avatar.hairColor,
      avatar.top,
      avatar.topColor,
      avatar.bottom,
      avatar.bottomColor,
      avatar.shoes,
      avatar.shoesColor,
      avatar.pet,
      created,
      created,
    ]);
    await agreements.add([id, RULES_VERSION, created]);
    if (id % 3 === 0) {
      await styles.add([
        id,
        'lilac',
        'dash',
        'oak',
        'mint',
        'pink',
        created,
        created,
      ]);
    }
    // 계속 쓰는 회원은 오늘까지, 떠난 회원은 가입 뒤 며칠(평균 열흘 남짓)만 체크한다
    const left = addDays(joined, Math.floor(-Math.log(1 - random()) * 10));
    const end = active || left > today ? today : left;
    const kinds = sample(ROOM_ITEM_KINDS, ROOM_ITEM_KINDS.length);
    const repeating = id === HEAVY ? 10 : active ? int(3, 5) : int(2, 3);
    for (let i = 0; i < repeating; i++) {
      // 계속 쓰는 회원의 반복 할 일은 일곱에 하나꼴로 중간에 지운다
      const deleted = active && id !== HEAVY && random() < 0.15;
      const last = await todo(id, {
        date: joined,
        weekdays: id === HEAVY || random() < 0.7 ? EVERY_DAY : MON_WED_FRI,
        kind: kinds[i % kinds.length],
        slot: i < kinds.length ? 0 : null,
        end: deleted ? addDays(joined, int(0, joinedDaysAgo)) : end,
        rate: id === HEAVY ? 1 : active ? 0.75 : 0.6,
        deleted,
      });
      if (last && (!lastCompleted || last > lastCompleted))
        lastCompleted = last;
    }
    // 계속 쓰는 회원은 일주일에 하나꼴로 한 번짜리 할 일을 둔다
    if (active && id !== HEAVY) {
      for (let day = joined; day <= today; day = addDays(day, int(5, 9))) {
        const last = await todo(id, {
          date: day,
          weekdays: null,
          kind: null,
          slot: null,
          end: day,
          rate: 0.8,
          deleted: false,
        });
        if (last && (!lastCompleted || last > lastCompleted))
          lastCompleted = last;
      }
    }
  }
  await users.add([
    id,
    created,
    created,
    active ? now : (lastCompleted ?? created),
    incomplete ? null : int(0, 4),
    incomplete ? null : 'Asia/Seoul',
    lastCompleted,
    incomplete ? null : `별${id}`,
    id.toString(36).padStart(16, '0'),
    `user_${id.toString(16).padStart(10, '0')}`,
  ]);
  await sessions.add([hashToken(memberToken(id)), id, now]);
  if (id % 10_000 === 0) console.log(`회원 ${id}명`);
}
for (const t of [
  users,
  avatars,
  agreements,
  styles,
  sessions,
  todos,
  completions,
])
  await t.flush();

// 이웃·방문·방명록·친구는 계속 쓰는 회원끼리 오간다
const actives = [];
for (let id = 1; id <= HEAVY; id++) if (isActive(id)) actives.push(id);
const others = (self, n, exclude = new Set()) => {
  const chosen = new Set();
  while (chosen.size < n) {
    const id = pick(actives);
    if (id !== self && !exclude.has(id)) chosen.add(id);
  }
  return [...chosen];
};

const neighbors = table('user_neighbors', [
  'user_id',
  'slot',
  'neighbor_id',
  'created_at',
]);
const neighborsOf = new Map();
for (const id of actives) {
  // 보통 회원의 0번 칸 이웃은 3년 쓴 회원이다(무거운 방 구경을 잰다)
  const list =
    id === TYPICAL
      ? [HEAVY, ...others(id, NEIGHBORS - 1, new Set([HEAVY]))]
      : others(id, NEIGHBORS);
  neighborsOf.set(id, list);
  for (const [slot, neighbor] of list.entries())
    await neighbors.add([id, slot, neighbor, now]);
}
await neighbors.flush();

// 최근 30일 방문(방 주인의 하루마다 한 줄, 반은 응원)과 방명록 글
const visits = table('room_visits', [
  'owner_id',
  'day',
  'visitor_id',
  'visited_at',
  'cheered_at',
]);
const guestbook = table('guestbook_entries', [
  'owner_id',
  'writer_id',
  'day',
  'body',
  'created_at',
]);
const visited = new Set();
async function visit(owner, visitor, day) {
  const key = `${owner}:${day}:${visitor}`;
  if (visited.has(key)) return;
  visited.add(key);
  const time = at(day, int(8, 22));
  if (time > now) return;
  await visits.add([
    owner,
    day,
    visitor,
    time,
    random() < 0.5 ? new Date(time.getTime() + 60_000) : null,
  ]);
}
for (let ago = 29; ago >= 0; ago--) {
  const day = addDays(today, -ago);
  for (const id of actives) {
    if (random() < 0.7) {
      for (const owner of sample(neighborsOf.get(id), 3))
        await visit(owner, id, day);
    }
    if (random() < 0.3) {
      const time = at(day, int(8, 22));
      if (time <= now)
        await guestbook.add([
          pick(neighborsOf.get(id)),
          id,
          day,
          pick(LINES),
          time,
        ]);
    }
  }
  // 보통 회원의 방에는 날마다 20명이 놀러 오고 5명이 방명록을 남긴다
  for (const visitor of others(TYPICAL, 20)) await visit(TYPICAL, visitor, day);
  for (const writer of others(TYPICAL, 5)) {
    const time = at(day, int(8, 22));
    if (time <= now)
      await guestbook.add([TYPICAL, writer, day, pick(LINES), time]);
  }
}
await visits.flush();
await guestbook.flush();

// 친구(한 쌍 두 줄, 내 신청을 받아 준 쪽이 accepted)와 신청, 차단
const friendships = table('friendships', [
  'user_id',
  'friend_id',
  'created_at',
  'accepted',
]);
const requests = table('friend_requests', [
  'requester_id',
  'recipient_id',
  'requested_at',
]);
const blocks = table('user_blocks', ['blocker_id', 'blocked_id', 'created_at']);
const paired = new Set();
const pair = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
async function befriend(requester, recipient) {
  if (paired.has(pair(requester, recipient))) return;
  paired.add(pair(requester, recipient));
  const time = new Date(now.getTime() - int(1, 90) * DAY_MS);
  await requests.add([requester, recipient, time]);
  await friendships.add([requester, recipient, time, 1]);
  await friendships.add([recipient, requester, time, 0]);
}
async function request(requester, recipient) {
  if (paired.has(pair(requester, recipient))) return;
  paired.add(pair(requester, recipient));
  await requests.add([requester, recipient, now]);
}
for (const id of others(TYPICAL, 30)) await befriend(TYPICAL, id);
for (const id of others(TYPICAL, 5)) await request(id, TYPICAL);
for (const id of others(TYPICAL, 3)) await request(TYPICAL, id);
for (const id of actives)
  for (const friend of others(id, 4)) await befriend(id, friend);
for (let i = 0; i < 5000; i++) await request(pick(actives), pick(actives));
for (let i = 0; i < 2000; i++) {
  const [blocker, blocked] = others(-1, 2, new Set([TYPICAL, HEAVY]));
  if (paired.has(pair(blocker, blocked))) continue;
  paired.add(pair(blocker, blocked));
  await blocks.add([blocker, blocked, now]);
}
await friendships.flush();
await requests.flush();
await blocks.flush();

// 관리자 회원 목록을 재는 관리자와 세션
await db.query(
  'INSERT INTO admins (id, name, webauthn_user_id, created_at) VALUES (1, ?, ?, ?)',
  [ADMIN_NAME, 'p'.repeat(86), now],
);
await db.query(
  'INSERT INTO admin_sessions (token_hash, admin_id, created_at, last_seen_at) VALUES (?, 1, ?, ?)',
  [hashToken(ADMIN_TOKEN), now, now],
);

// 넣은 뒤 옵티마이저 통계를 새로 만든다
const [tables] = await db.query(
  "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'",
);
for (const { name } of tables) await db.query(`ANALYZE TABLE \`${name}\``);
await db.end();
for (const [name, count] of counts) console.log(`${name}: ${count}줄`);
