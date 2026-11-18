// 관리자 회원 화면의 목록·상세와 정지·정지 풀기·계정 삭제. 보거나 조치하면 접속기록에 남긴다
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { REPORT_REASON_LABELS, type ReportReason } from '@starlit-days/shared';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  MoreThan,
  type Repository,
} from 'typeorm';
import {
  AccessLogsService,
  type Actor,
} from '../access-logs/access-logs.service.js';
import { Report } from '../reports/report.entity.js';
import {
  activeSuspension,
  oneYearAfter,
  removeMember,
} from '../users/account-records.js';
import { User } from '../users/user.entity.js';
import {
  type IdentityProvider,
  UserIdentity,
} from '../users/user-identity.entity.js';
import { UserRuleAgreement } from '../users/user-rule-agreement.entity.js';
import { UserSuspension } from '../users/user-suspension.entity.js';

export const USER_PAGE_SIZE = 50;

// 목록 한 줄. 구글 계정 번호(sub)는 관리자가 쓸 데가 없어 넣지 않는다.
// nickname은 아직 짓지 않았으면, rulesVersion(가장 최근에 동의한 이용 규칙 판)은 아직 동의하지 않았으면,
// suspendedUntil은 정지 중이 아니면 null이다
export type UserListRow = {
  id: number;
  nickname: string | null;
  createdAt: string;
  lastLoginAt: string;
  providers: IdentityProvider[];
  rulesVersion: string | null;
  suspendedUntil: string | null;
};

// 정지 기록 한 줄. liftedAt은 관리자가 일찍 풀지 않았으면 null이다
export type SuspensionRow = {
  id: number;
  reason: ReportReason;
  startsAt: string;
  endsAt: string;
  createdBy: string;
  liftedAt: string | null;
  liftedBy: string | null;
};

// 상세. suspensions는 늦게 정지한 순 전부이고, reports는 이 회원이 신고당한 수와 그 가운데 처리할 것이다
export type UserDetail = UserListRow & {
  nicknameRemoved: boolean;
  suspensions: SuspensionRow[];
  reports: { total: number; open: number };
};

export type SuspendRequest = { days: 7 | 30; reason: ReportReason };

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserIdentity)
    private readonly identities: Repository<UserIdentity>,
    @InjectRepository(UserRuleAgreement)
    private readonly agreements: Repository<UserRuleAgreement>,
    private readonly accessLogs: AccessLogsService,
  ) {}

  // 최근 가입부터 한 쪽씩. total이 전체 회원 수다. 화면에 보낸 회원 번호를 남긴다.
  // 웹 체험판의 체험 마을 회원(방문자·시연 이웃)은 실제 회원이 아니라서 빼고 센다
  async list(
    page: number,
    actor: Actor,
  ): Promise<{ rows: UserListRow[]; total: number }> {
    const [users, total] = await this.users.findAndCount({
      where: { villageId: IsNull() },
      order: { id: 'DESC' },
      skip: (page - 1) * USER_PAGE_SIZE,
      take: USER_PAGE_SIZE,
    });
    const ids = users.map(({ id }) => id);
    const [identities, agreements, suspensions] = ids.length
      ? await Promise.all([
          this.identities
            .createQueryBuilder('identity')
            .select(['identity.userId', 'identity.provider'])
            .where('identity.userId IN (:...ids)', { ids })
            .getMany(),
          // 늦게 동의한 판이 뒤에 온다
          this.agreements.find({
            where: { userId: In(ids) },
            order: { agreedAt: 'ASC', version: 'ASC' },
          }),
          this.dataSource.manager.findBy(UserSuspension, {
            userId: In(ids),
            liftedAt: IsNull(),
            endsAt: MoreThan(new Date()),
          }),
        ])
      : [[], [], []];
    await this.accessLogs.record({
      ...actor,
      action: 'users.list',
      detail: `${page}쪽`,
      userIds: ids,
    });
    return {
      rows: users.map((user) => ({
        id: user.id,
        nickname: user.nickname,
        createdAt: user.createdAt.toISOString(),
        lastLoginAt: user.lastLoginAt.toISOString(),
        providers: identities
          .filter((identity) => identity.userId === user.id)
          .map((identity) => identity.provider),
        rulesVersion:
          agreements.findLast((agreement) => agreement.userId === user.id)
            ?.version ?? null,
        suspendedUntil:
          suspensions
            .find((suspension) => suspension.userId === user.id)
            ?.endsAt.toISOString() ?? null,
      })),
      total,
    };
  }

  // 없는 회원(지운 회원 포함)이면 404다
  async detail(id: number, actor: Actor): Promise<UserDetail> {
    const { manager } = this.dataSource;
    const user = await manager.findOneBy(User, { id });
    if (!user) throw new NotFoundException({ error: 'not-found' });
    const now = new Date();
    const [identities, agreement, suspensions, total, open] = await Promise.all(
      [
        manager.findBy(UserIdentity, { userId: id }),
        manager.findOne(UserRuleAgreement, {
          where: { userId: id },
          order: { agreedAt: 'DESC', version: 'DESC' },
        }),
        manager.find(UserSuspension, {
          where: { userId: id },
          order: { startsAt: 'DESC', id: 'DESC' },
        }),
        manager.countBy(Report, { reportedId: id }),
        manager.countBy(Report, { reportedId: id, closedAt: IsNull() }),
      ],
    );
    await this.accessLogs.record({
      ...actor,
      action: 'users.view',
      detail: `${id}번 회원`,
      userIds: [id],
    });
    const active = suspensions.find(
      (suspension) => suspension.liftedAt === null && suspension.endsAt > now,
    );
    return {
      id,
      nickname: user.nickname,
      nicknameRemoved: user.nicknameRemoved,
      createdAt: user.createdAt.toISOString(),
      lastLoginAt: user.lastLoginAt.toISOString(),
      providers: identities.map((identity) => identity.provider),
      rulesVersion: agreement?.version ?? null,
      suspendedUntil: active?.endsAt.toISOString() ?? null,
      suspensions: suspensions.map((suspension) => ({
        id: suspension.id,
        reason: suspension.reason,
        startsAt: suspension.startsAt.toISOString(),
        endsAt: suspension.endsAt.toISOString(),
        createdBy: suspension.createdBy,
        liftedAt: suspension.liftedAt?.toISOString() ?? null,
        liftedBy: suspension.liftedBy,
      })),
      reports: { total, open },
    };
  }

  // 지금부터 days일 정지한다. 이미 정지 중이면 409 already-suspended다(풀고 다시 정지한다)
  async suspend(
    id: number,
    { days, reason }: SuspendRequest,
    actor: Actor,
  ): Promise<void> {
    await this.locked(id, async (manager, now) => {
      if (await activeSuspension(manager, id, now))
        throw new ConflictException({ error: 'already-suspended' });
      await manager.insert(UserSuspension, {
        userId: id,
        reason,
        startsAt: now,
        endsAt: new Date(now.getTime() + days * 24 * 60 * 60_000),
        createdBy: actor.admin.name,
        liftedAt: null,
        liftedBy: null,
        purgeAfter: null,
      });
      await this.accessLogs.record(
        {
          ...actor,
          action: 'users.suspend',
          detail: `${id}번 회원 ${days}일 정지(${REPORT_REASON_LABELS[reason]})`,
          userIds: [id],
        },
        manager,
      );
    });
  }

  // 정지 중이 아니면(이미 풀었거나 끝났으면) 409 not-suspended다
  async lift(id: number, actor: Actor): Promise<void> {
    await this.locked(id, async (manager, now) => {
      const suspension = await activeSuspension(manager, id, now);
      if (!suspension) throw new ConflictException({ error: 'not-suspended' });
      await manager.update(
        UserSuspension,
        { id: suspension.id },
        { liftedAt: now, liftedBy: actor.admin.name },
      );
      await this.accessLogs.record(
        {
          ...actor,
          action: 'users.unsuspend',
          detail: `${id}번 회원 정지 풀기`,
          userIds: [id],
        },
        manager,
      );
    });
  }

  // 계정을 지우고 1년 동안 같은 로그인 수단 계정의 다시 가입을 막는다. 신고당한 기록과 정지 기록은 1년 뒤 지운다
  async remove(id: number, reason: ReportReason, actor: Actor): Promise<void> {
    await this.locked(id, async (manager, now) => {
      await removeMember(manager, id, now, {
        until: oneYearAfter(now),
        cause: 'deleted',
      });
      await this.accessLogs.record(
        {
          ...actor,
          action: 'users.delete',
          detail: `${id}번 회원 계정 삭제(${REPORT_REASON_LABELS[reason]})`,
          userIds: [id],
        },
        manager,
      );
    });
    this.logger.log(`관리자 회원 삭제(회원 ${id})`);
  }

  // 회원 행을 쓰기 잠금으로 읽은 트랜잭션에서 조치한다. 회원의 계정 삭제·다른 관리자의 조치와 엇갈리지 않는다.
  // 없는 회원이면 404이고, 접속기록을 못 남기면 아무것도 바뀌지 않는다
  private async locked(
    id: number,
    work: (manager: EntityManager, now: Date) => Promise<void>,
  ): Promise<void> {
    await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      const user = await manager.findOne(User, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new NotFoundException({ error: 'not-found' });
      await work(manager, new Date());
    });
  }
}
