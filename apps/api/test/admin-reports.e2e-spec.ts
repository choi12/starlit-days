// 실제 MySQL로 관리자 신고 목록(처리할 것·처리한 것, 사본 빼기)·상세(사본과 지금 상태, 받은 신고 수)·처리(글·닉네임 지우기,
// 같은 대상의 처리할 신고 같이 닫기, 바뀐 상태면 409)와 그 접속기록을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import type { ReportSource } from '@starlit-days/shared';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AdminAccessLog } from '../src/access-logs/admin-access-log.entity.js';
import { Admin } from '../src/admin-auth/admin.entity.js';
import { AdminSessionsService } from '../src/admin-auth/admin-sessions.service.js';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { GuestbookEntry } from '../src/guestbook/guestbook-entry.entity.js';
import { Report } from '../src/reports/report.entity.js';
import { newHandle, newRoomKey, User } from '../src/users/user.entity.js';

const SESSION = '__Host-admin_session';
const DAY = '2026-11-18';

describe('관리자 신고', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let logs: Repository<AdminAccessLog>;
  let users: Repository<User>;
  let reports: Repository<Report>;
  let entries: Repository<GuestbookEntry>;
  let session = '';
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';
  // 신고한 사람(나비)과 신고당한 사람(곰돌이), 다른 회원(멍멍)
  let reporter = 0;
  let bear = 0;
  let dog = 0;

  function call(
    method: 'GET' | 'POST',
    url: string,
    {
      body,
      cookies = { [SESSION]: session },
    }: { body?: unknown; cookies?: Record<string, string> } = {},
  ) {
    return app.inject({
      method,
      url,
      headers: {
        'sec-fetch-site': 'same-origin',
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      cookies,
      payload: body === undefined ? undefined : JSON.stringify(body),
      remoteAddress: client,
    });
  }

  async function member(nickname: string | null): Promise<number> {
    const now = new Date();
    const { identifiers } = await users.insert({
      createdAt: now,
      ageConfirmedAt: now,
      roomKey: newRoomKey(),
      handle: newHandle(),
      lastLoginAt: now,
      nickname,
    });
    return identifiers[0].id as number;
  }

  // 방명록 글을 바로 넣고 글 번호를 돌려준다
  async function record(writerId: number, body: string | null = '나쁜 글') {
    const { identifiers } = await entries.insert({
      ownerId: reporter,
      writerId,
      day: DAY,
      body,
      createdAt: new Date(),
    });
    return identifiers[0].id as number;
  }

  // 신고를 바로 넣고 번호를 돌려준다. 글 번호를 주면 글 신고다
  async function filed(
    fields: Partial<Report> & { source?: ReportSource } = {},
  ): Promise<number> {
    const { identifiers } = await reports.insert({
      reporterId: reporter,
      reportedId: bear,
      source: fields.guestbookEntryId ? 'guestbook' : 'room',
      reason: 'abuse',
      nickname: '곰돌이',
      createdAt: new Date('2026-11-18T03:00:00Z'),
      ...fields,
    });
    return identifiers[0].id as number;
  }

  function close(id: number, body: unknown) {
    return call('POST', `/admin/reports/${id}/close`, { body });
  }

  const lastLog = async () =>
    (await logs.find({ order: { id: 'ASC' } })).at(-1);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(
      new NodeAdapter(nodeAdapterOptions),
    );
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    logs = db.getRepository(AdminAccessLog);
    users = db.getRepository(User);
    reports = db.getRepository(Report);
    entries = db.getRepository(GuestbookEntry);
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
    // 신고는 회원이 지워져도 남으므로 따로 비운다
    await reports.clear();
    await db.createQueryBuilder().delete().from(User).execute();
    await logs.clear();
    await db.createQueryBuilder().delete().from(Admin).execute();
    const { identifiers } = await db.getRepository(Admin).insert({
      name: '운영자',
      webauthnUserId: 'a'.repeat(86),
      createdAt: new Date(),
    });
    session = await app
      .get(AdminSessionsService)
      .create(identifiers[0].id as number);
    reporter = await member('나비');
    bear = await member('곰돌이');
    dog = await member('멍멍');
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 401, 다른 출처면 403이고 아무것도 바꾸거나 남기지 않는다', async () => {
    const id = await filed();
    for (const [method, url] of [
      ['GET', '/admin/reports'],
      ['GET', `/admin/reports/${id}`],
      ['POST', `/admin/reports/${id}/close`],
    ] as const) {
      const res = await call(method, url, {
        body:
          method === 'POST'
            ? { removeBody: false, removeNickname: '곰돌이' }
            : undefined,
        cookies: {},
      });
      expect(res.statusCode, url).toBe(401);
    }
    const crossSite = await app.inject({
      method: 'POST',
      url: `/admin/reports/${id}/close`,
      headers: {
        'sec-fetch-site': 'cross-site',
        'content-type': 'application/json',
      },
      cookies: { [SESSION]: session },
      payload: JSON.stringify({ removeBody: false, removeNickname: '곰돌이' }),
      remoteAddress: client,
    });
    expect(crossSite.statusCode).toBe(403);
    expect(await logs.count()).toBe(0);
    expect((await reports.findOneByOrFail({ id })).closedAt).toBeNull();
    expect((await users.findOneByOrFail({ id: bear })).nickname).toBe('곰돌이');
  });

  it('처리할 신고는 먼저 들어온 순, 처리한 신고는 늦게 처리한 순이고, 목록에는 사본을 넣지 않는다', async () => {
    const first = await filed({ reason: 'sexual' });
    const second = await filed({ reportedId: dog, nickname: '멍멍' });
    const closedEarly = await filed({
      closedAt: new Date('2026-11-18T04:00:00Z'),
      closedBy: '운영자',
      removedNickname: true,
    });
    const closedLate = await filed({
      reporterId: null,
      closedAt: new Date('2026-11-18T05:00:00Z'),
      closedBy: '다른 관리자',
    });

    const open = await call('GET', '/admin/reports');
    expect(open.statusCode).toBe(200);
    expect(open.headers['cache-control']).toBe('no-store');
    expect(open.json()).toEqual({
      status: 'open',
      rows: [
        {
          id: first,
          createdAt: '2026-11-18T03:00:00.000Z',
          source: 'room',
          reason: 'sexual',
          reporterId: reporter,
          reportedId: bear,
          closedAt: null,
          closedBy: null,
          removedBody: false,
          removedNickname: false,
        },
        expect.objectContaining({ id: second, reportedId: dog }),
      ],
      total: 2,
      page: 1,
      pageSize: 50,
    });
    expect(open.body).not.toContain('곰돌이');
    expect(open.body).not.toContain('멍멍');
    expect(await lastLog()).toMatchObject({
      adminName: '운영자',
      ip: client,
      action: 'reports.list',
      detail: '처리할 신고 1쪽',
      signupIds: [],
      userIds: [reporter, bear, dog],
    });

    const closed = await call('GET', '/admin/reports?status=closed');
    expect(closed.json()).toMatchObject({
      status: 'closed',
      rows: [
        {
          id: closedLate,
          reporterId: null,
          closedAt: '2026-11-18T05:00:00.000Z',
          closedBy: '다른 관리자',
        },
        { id: closedEarly, removedNickname: true },
      ],
      total: 2,
    });
    expect(await lastLog()).toMatchObject({
      detail: '처리한 신고 1쪽',
      userIds: [bear, reporter],
    });
  });

  it('50건씩 나누고, 상태나 쪽이 틀리면 400이다', async () => {
    for (let i = 0; i < 51; i += 1) await filed({ nickname: `곰${i}` });
    const second = await call('GET', '/admin/reports?page=2');
    expect(second.json()).toMatchObject({ total: 51, page: 2 });
    expect(second.json<{ rows: unknown[] }>().rows).toHaveLength(1);

    for (const [query, error] of [
      ['status=all', 'invalid-status'],
      ['page=0', 'invalid-page'],
    ]) {
      const res = await call('GET', `/admin/reports?${query}`);
      expect(res.statusCode, query).toBe(400);
      expect(res.json()).toEqual({ error });
    }
  });

  it('상세는 사본과 지금 닉네임·글 상태, 신고당한 회원이 받은 신고 수를 주고 접속기록에 남긴다', async () => {
    const entry = await record(bear, '나쁜 글');
    const id = await filed({ guestbookEntryId: entry, body: '나쁜 글' });
    await filed({ reason: 'spam', closedAt: new Date(), closedBy: '운영자' });
    await filed({
      closedAt: new Date(),
      closedBy: '운영자',
      removedNickname: true,
    });
    await filed({ reportedId: dog, nickname: '멍멍' });
    await users.update({ id: bear }, { nickname: '바꾼곰' });

    const res = await call('GET', `/admin/reports/${id}`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      report: {
        id,
        createdAt: '2026-11-18T03:00:00.000Z',
        source: 'guestbook',
        reason: 'abuse',
        reporterId: reporter,
        reportedId: bear,
        closedAt: null,
        closedBy: null,
        removedBody: false,
        removedNickname: false,
        nickname: '곰돌이',
        body: '나쁜 글',
        current: { member: true, nickname: '바꾼곰', entry: 'present' },
        history: { total: 3, open: 1, removed: 1 },
      },
    });
    expect(await lastLog()).toMatchObject({
      action: 'reports.view',
      detail: `${id}번 신고`,
      userIds: [reporter, bear],
    });

    // 글이 지워졌거나 사라졌고, 회원이 탈퇴한 뒤
    await entries.update({ id: entry }, { body: null });
    expect(
      (await call('GET', `/admin/reports/${id}`)).json().report.current.entry,
    ).toBe('removed');
    await users.delete({ id: bear });
    expect(
      (await call('GET', `/admin/reports/${id}`)).json().report,
    ).toMatchObject({
      reportedId: null,
      nickname: '곰돌이',
      body: '나쁜 글',
      current: { member: false, nickname: null, entry: 'gone' },
      history: null,
    });

    // 닉네임 신고에는 글 상태가 없다
    const room = await filed({ reportedId: dog, nickname: '멍멍' });
    expect(
      (await call('GET', `/admin/reports/${room}`)).json().report.current,
    ).toEqual({ member: true, nickname: '멍멍', entry: null });

    expect((await call('GET', '/admin/reports/999999')).statusCode).toBe(404);
    expect((await call('GET', '/admin/reports/abc')).statusCode).toBe(400);
  });

  it('조치 없이 닫으면 그 신고만 닫고 아무것도 지우지 않는다', async () => {
    const entry = await record(bear);
    const id = await filed({ guestbookEntryId: entry, body: '나쁜 글' });
    const same = await filed({ guestbookEntryId: entry, body: '나쁜 글' });

    const res = await close(id, { removeBody: false, removeNickname: null });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ closedIds: [id] });
    expect(await reports.findOneByOrFail({ id })).toMatchObject({
      closedBy: '운영자',
      removedBody: false,
      removedNickname: false,
    });
    expect((await reports.findOneByOrFail({ id })).closedAt).not.toBeNull();
    expect((await reports.findOneByOrFail({ id: same })).closedAt).toBeNull();
    expect((await entries.findOneByOrFail({ id: entry })).body).toBe('나쁜 글');
    expect((await users.findOneByOrFail({ id: bear })).nickname).toBe('곰돌이');
    expect(await lastLog()).toMatchObject({
      action: 'reports.close',
      detail: `${id}번 신고: 조치 없음`,
      userIds: [bear],
    });
  });

  it('글을 지우면 글 칸만 비우고, 같은 글의 처리할 신고도 같이 닫는다', async () => {
    const entry = await record(bear);
    const other = await record(bear, '다른 글');
    const id = await filed({ guestbookEntryId: entry, body: '나쁜 글' });
    const same = await filed({
      reporterId: dog,
      guestbookEntryId: entry,
      body: '나쁜 글',
    });
    const earlier = new Date('2026-11-18T04:00:00Z');
    const alreadyClosed = await filed({
      guestbookEntryId: entry,
      body: '나쁜 글',
      closedAt: earlier,
      closedBy: '다른 관리자',
    });
    const otherEntry = await filed({
      guestbookEntryId: other,
      body: '다른 글',
    });
    const nickname = await filed();

    const res = await close(same, { removeBody: true, removeNickname: null });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ closedIds: [id, same] });
    expect(await entries.findOneByOrFail({ id: entry })).toMatchObject({
      body: null,
    });
    for (const closed of [id, same]) {
      expect(await reports.findOneByOrFail({ id: closed })).toMatchObject({
        closedBy: '운영자',
        removedBody: true,
        removedNickname: false,
      });
    }
    expect(await reports.findOneByOrFail({ id: alreadyClosed })).toMatchObject({
      closedAt: earlier,
      closedBy: '다른 관리자',
    });
    for (const open of [otherEntry, nickname]) {
      expect((await reports.findOneByOrFail({ id: open })).closedAt).toBeNull();
    }
    expect((await entries.findOneByOrFail({ id: other })).body).toBe('다른 글');
    expect(await lastLog()).toMatchObject({
      detail: `${same}번 신고: 글 지움, 같은 대상 1건 함께`,
      userIds: [bear],
    });
  });

  it('닉네임을 지우면 지운 표시를 켜고, 같은 닉네임의 처리할 닉네임 신고도 같이 닫는다', async () => {
    const entry = await record(bear);
    const id = await filed();
    const cheer = await filed({ source: 'cheer', reporterId: dog });
    const older = await filed({ nickname: '옛곰' });
    const post = await filed({ guestbookEntryId: entry, body: '나쁜 글' });
    const otherMember = await filed({ reportedId: dog, nickname: '곰돌이' });

    const res = await close(id, {
      removeBody: false,
      removeNickname: '곰돌이',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ closedIds: [id, cheer] });
    expect(await users.findOneByOrFail({ id: bear })).toMatchObject({
      nickname: null,
      nicknameRemoved: true,
    });
    for (const closed of [id, cheer]) {
      expect(await reports.findOneByOrFail({ id: closed })).toMatchObject({
        removedBody: false,
        removedNickname: true,
      });
    }
    // 옛 닉네임 신고, 글 신고, 다른 회원 신고는 그대로 남는다
    for (const open of [older, post, otherMember]) {
      expect((await reports.findOneByOrFail({ id: open })).closedAt).toBeNull();
    }
    expect(await lastLog()).toMatchObject({
      detail: `${id}번 신고: 닉네임 지움, 같은 대상 1건 함께`,
    });
  });

  it('글 신고에서 글과 닉네임을 같이 지운다', async () => {
    const entry = await record(bear);
    const id = await filed({ guestbookEntryId: entry, body: '나쁜 글' });

    const res = await close(id, { removeBody: true, removeNickname: '곰돌이' });
    expect(res.json()).toEqual({ closedIds: [id] });
    expect(await reports.findOneByOrFail({ id })).toMatchObject({
      removedBody: true,
      removedNickname: true,
    });
    expect((await entries.findOneByOrFail({ id: entry })).body).toBeNull();
    expect((await users.findOneByOrFail({ id: bear })).nickname).toBeNull();
    expect(await lastLog()).toMatchObject({
      detail: `${id}번 신고: 글 지움·닉네임 지움`,
    });
  });

  it('이미 처리했거나 지울 것이 없거나 바뀌었으면 409이고 아무것도 바꾸거나 남기지 않는다', async () => {
    const removed = await record(bear, null);
    const live = await record(bear);
    const closed = await filed({ closedAt: new Date(), closedBy: '운영자' });
    const nicknameReport = await filed();
    const removedEntry = await filed({ guestbookEntryId: removed, body: '글' });
    const liveEntry = await filed({ guestbookEntryId: live, body: '나쁜 글' });
    const gone = await filed({ reportedId: null });

    for (const [id, body, error] of [
      [closed, { removeBody: false, removeNickname: null }, 'already-closed'],
      [
        nicknameReport,
        { removeBody: true, removeNickname: null },
        'entry-gone',
      ],
      [removedEntry, { removeBody: true, removeNickname: null }, 'entry-gone'],
      [
        nicknameReport,
        { removeBody: false, removeNickname: '다른곰' },
        'nickname-changed',
      ],
      // 글은 지울 수 있어도 닉네임이 바뀌었으면 글도 지우지 않는다
      [
        liveEntry,
        { removeBody: true, removeNickname: '다른곰' },
        'nickname-changed',
      ],
      [gone, { removeBody: false, removeNickname: '곰돌이' }, 'member-gone'],
    ] as const) {
      const res = await close(id, body);
      expect(res.statusCode, error).toBe(409);
      expect(res.json()).toEqual({ error });
    }
    expect(
      (await reports.find({ order: { id: 'ASC' } })).map((r) => r.closedAt),
    ).toEqual([expect.any(Date), null, null, null, null]);
    expect((await entries.findOneByOrFail({ id: live })).body).toBe('나쁜 글');
    expect((await users.findOneByOrFail({ id: bear })).nickname).toBe('곰돌이');
    expect(await logs.count()).toBe(0);
  });

  it('없는 신고는 404, 틀린 본문은 400이다', async () => {
    const id = await filed();
    expect(
      (await close(999_999, { removeBody: false, removeNickname: null }))
        .statusCode,
    ).toBe(404);
    for (const body of [
      undefined,
      {},
      { removeBody: false },
      { removeBody: 'yes', removeNickname: null },
      { removeBody: false, removeNickname: '' },
      { removeBody: false, removeNickname: '아홉글자닉네임이다' },
      { removeBody: false, removeNickname: null, note: '메모' },
    ]) {
      const res = await close(id, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await reports.findOneByOrFail({ id })).closedAt).toBeNull();
  });
});
