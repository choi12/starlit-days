// 실제 MySQL로 관리자 회원 목록(최근 가입순, 닉네임·동의한 이용 규칙 판, 구글 계정 번호 빼기)과 그 접속기록을 확인한다
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { RULES_VERSION } from '@starlit-days/shared';
import { DataSource, type Repository } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AdminAccessLog } from '../src/access-logs/admin-access-log.entity.js';
import { Admin } from '../src/admin-auth/admin.entity.js';
import { AdminSessionsService } from '../src/admin-auth/admin-sessions.service.js';
import { nodeAdapterOptions, setupApp } from '../src/app-setup.js';
import { AppModule } from '../src/app.module.js';
import { User } from '../src/users/user.entity.js';
import { UserIdentity } from '../src/users/user-identity.entity.js';
import { UserRuleAgreement } from '../src/users/user-rule-agreement.entity.js';

const SESSION = '__Host-admin_session';

describe('관리자 회원 목록', () => {
  let app: NestNodeApplication;
  let db: DataSource;
  let logs: Repository<AdminAccessLog>;
  let session = '';
  // 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다
  let nextClient = 1;
  let client = '';

  function list(
    url: string,
    cookies: Record<string, string> = { [SESSION]: session },
  ) {
    return app.inject({
      method: 'GET',
      url,
      headers: { 'sec-fetch-site': 'same-origin' },
      cookies,
      remoteAddress: client,
    });
  }

  async function addUser(createdAt: string, lastLoginAt: string, sub: string) {
    const { identifiers } = await db.getRepository(User).insert({
      createdAt: new Date(createdAt),
      ageConfirmedAt: new Date(createdAt),
      lastLoginAt: new Date(lastLoginAt),
    });
    const id = identifiers[0].id as number;
    await db.getRepository(UserIdentity).insert({
      provider: 'google',
      subject: sub,
      userId: id,
      createdAt: new Date(createdAt),
    });
    return id;
  }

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
  });

  beforeEach(async () => {
    client = `203.0.113.${nextClient++}`;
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
  });

  afterAll(async () => {
    // beforeAll이 실패하면 app이 없다
    await app?.close();
  });

  it('로그인하지 않으면 401이고 아무것도 남기지 않는다', async () => {
    await addUser('2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z', 'google-1');
    const res = await list('/admin/users', {});
    expect(res.statusCode).toBe(401);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(await logs.count()).toBe(0);
  });

  it('최근 가입부터 닉네임·가장 늦게 동의한 이용 규칙 판과 함께 보여 주고 전체 회원 수를 주며, 구글 계정 번호는 담지 않는다', async () => {
    const older = await addUser(
      '2026-11-01T00:00:00Z',
      '2026-11-10T00:00:00Z',
      'google-1',
    );
    const newer = await addUser(
      '2026-11-02T00:00:00Z',
      '2026-11-02T00:00:00Z',
      'google-2',
    );
    await db.getRepository(User).update({ id: older }, { nickname: '별빛' });
    await db.getRepository(UserRuleAgreement).insert([
      {
        userId: older,
        version: RULES_VERSION,
        agreedAt: new Date('2026-11-10T00:00:00Z'),
      },
      {
        userId: older,
        version: '2026-01-01',
        agreedAt: new Date('2026-11-01T00:00:00Z'),
      },
    ]);

    const res = await list('/admin/users');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({
      rows: [
        {
          id: newer,
          nickname: null,
          createdAt: '2026-11-02T00:00:00.000Z',
          lastLoginAt: '2026-11-02T00:00:00.000Z',
          providers: ['google'],
          rulesVersion: null,
        },
        {
          id: older,
          nickname: '별빛',
          createdAt: '2026-11-01T00:00:00.000Z',
          lastLoginAt: '2026-11-10T00:00:00.000Z',
          providers: ['google'],
          rulesVersion: RULES_VERSION,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 50,
    });
    expect(res.body).not.toContain('google-1');

    expect(await logs.find()).toEqual([
      expect.objectContaining({
        adminName: '운영자',
        ip: client,
        action: 'users.list',
        detail: '1쪽',
        signupIds: [],
        userIds: [newer, older],
      }),
    ]);
  });

  it('50명씩 나누고, 넘친 쪽은 빈 목록과 전체 수를 준다', async () => {
    for (let i = 0; i < 51; i += 1) {
      await addUser('2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z', `g-${i}`);
    }
    const second = await list('/admin/users?page=2');
    expect(second.json()).toMatchObject({ total: 51, page: 2 });
    expect(second.json<{ rows: unknown[] }>().rows).toHaveLength(1);

    const beyond = await list('/admin/users?page=3');
    expect(beyond.json()).toMatchObject({ rows: [], total: 51 });
    expect((await logs.find({ order: { id: 'ASC' } })).at(-1)).toMatchObject({
      detail: '3쪽',
      userIds: [],
    });

    expect((await list('/admin/users?page=0')).statusCode).toBe(400);
  });
});
