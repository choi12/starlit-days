// 관리자 신고 화면의 목록·상세와 처리(방명록 글·닉네임 지우기). 보거나 처리하면 접속기록에 남긴다
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ReportReason } from '@starlit-days/shared';
import {
  DataSource,
  type EntityManager,
  type FindOptionsWhere,
  In,
  IsNull,
  Not,
} from 'typeorm';
import {
  AccessLogsService,
  type Actor,
} from '../access-logs/access-logs.service.js';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { Report, type ReportSource } from '../reports/report.entity.js';
import { User } from '../users/user.entity.js';

export const REPORT_PAGE_SIZE = 50;

// open은 처리할 신고(먼저 들어온 순), closed는 처리한 신고(늦게 처리한 순)
export type ReportStatus = 'open' | 'closed';

// 목록 한 줄. 닉네임·글 사본은 상세에서만 준다. 회원 번호는 탈퇴하면 null이다
export type ReportListRow = {
  id: number;
  createdAt: string;
  source: ReportSource;
  reason: ReportReason;
  reporterId: number | null;
  reportedId: number | null;
  closedAt: string | null;
  closedBy: string | null;
  removedBody: boolean;
  removedNickname: boolean;
};

// 상세. nickname·body는 신고할 때의 사본이고, current는 지금 상태다.
// current.nickname은 신고당한 회원의 지금 닉네임(탈퇴했으면 member가 false), entry는 글 신고의 글이
// 있는지(present), 지워졌는지(removed), 30일이 지나거나 탈퇴로 사라졌는지(gone)다.
// history는 신고당한 회원이 받은 모든 신고 수, 그 가운데 처리할 것, 처리하며 글·닉네임을 지운 것이다
export type ReportDetail = ReportListRow & {
  nickname: string | null;
  body: string | null;
  current: {
    member: boolean;
    nickname: string | null;
    entry: 'present' | 'removed' | 'gone' | null;
  };
  history: { total: number; open: number; removed: number } | null;
};

// 처리할 때 지울 것. removeNickname은 관리자가 상세에서 본 지금 닉네임이고, 지우지 않으면 null이다
export type CloseRequest = {
  removeBody: boolean;
  removeNickname: string | null;
};

@Injectable()
export class AdminReportsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly accessLogs: AccessLogsService,
  ) {}

  // 한 쪽씩. total이 그 상태의 신고 수다. 화면에 보낸 회원 번호를 남긴다
  async list(
    status: ReportStatus,
    page: number,
    actor: Actor,
  ): Promise<{ rows: ReportListRow[]; total: number }> {
    const [reports, total] = await this.dataSource.manager.findAndCount(
      Report,
      status === 'open'
        ? {
            where: { closedAt: IsNull() },
            order: { id: 'ASC' },
            skip: (page - 1) * REPORT_PAGE_SIZE,
            take: REPORT_PAGE_SIZE,
          }
        : {
            where: { closedAt: Not(IsNull()) },
            order: { closedAt: 'DESC', id: 'DESC' },
            skip: (page - 1) * REPORT_PAGE_SIZE,
            take: REPORT_PAGE_SIZE,
          },
    );
    await this.accessLogs.record({
      ...actor,
      action: 'reports.list',
      detail: `${status === 'open' ? '처리할' : '처리한'} 신고 ${page}쪽`,
      userIds: memberIds(reports),
    });
    return { rows: reports.map(toRow), total };
  }

  // 없는 번호면 404다
  async detail(id: number, actor: Actor): Promise<ReportDetail> {
    const { manager } = this.dataSource;
    const report = await manager.findOneBy(Report, { id });
    if (!report) throw new NotFoundException({ error: 'not-found' });
    const [member, entry, history] = await Promise.all([
      report.reportedId === null
        ? null
        : manager.findOne(User, {
            select: { id: true, nickname: true },
            where: { id: report.reportedId },
          }),
      report.guestbookEntryId === null
        ? null
        : manager.findOneBy(GuestbookEntry, { id: report.guestbookEntryId }),
      report.reportedId === null
        ? null
        : this.history(manager, report.reportedId),
    ]);
    await this.accessLogs.record({
      ...actor,
      action: 'reports.view',
      detail: `${id}번 신고`,
      userIds: memberIds([report]),
    });
    return {
      ...toRow(report),
      nickname: report.nickname,
      body: report.body,
      current: {
        member: member !== null,
        nickname: member?.nickname ?? null,
        entry:
          report.source !== 'guestbook'
            ? null
            : !entry
              ? 'gone'
              : entry.body === null
                ? 'removed'
                : 'present',
      },
      history,
    };
  }

  // 신고를 처리한다. 지우면 같은 대상의 처리할 신고(같은 글의 글 신고, 같은 회원의 같은 닉네임의 닉네임 신고)도
  // 같은 조치로 닫고, 아무것도 지우지 않으면 그 신고만 조치 없이 닫는다. 닫은 신고 번호를 돌려준다.
  // 접속기록은 같은 트랜잭션이라 기록을 못 남기면 아무것도 바뀌지 않는다
  async close(
    id: number,
    { removeBody, removeNickname }: CloseRequest,
    actor: Actor,
  ): Promise<number[]> {
    return this.dataSource.transaction(async (manager) => {
      const report = await manager.findOne(Report, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!report) throw new NotFoundException({ error: 'not-found' });
      if (report.closedAt)
        throw new ConflictException({ error: 'already-closed' });
      const now = new Date();
      const closing = { closedAt: now, closedBy: actor.admin.name };
      const sameBody: number[] = [];
      const sameNickname: number[] = [];

      if (removeBody) {
        const entryId = report.guestbookEntryId;
        // 닉네임 신고이거나, 글 줄이 사라졌거나, 이미 지운 글이다
        const { affected } =
          entryId === null
            ? { affected: 0 }
            : await manager.update(
                GuestbookEntry,
                { id: entryId, body: Not(IsNull()) },
                { body: null },
              );
        if (!affected || entryId === null)
          throw new ConflictException({ error: 'entry-gone' });
        sameBody.push(
          ...(await openIds(manager, id, { guestbookEntryId: entryId })),
        );
      }

      if (removeNickname !== null) {
        const member =
          report.reportedId === null
            ? null
            : await manager.findOne(User, {
                where: { id: report.reportedId },
                lock: { mode: 'pessimistic_write' },
              });
        if (!member) throw new ConflictException({ error: 'member-gone' });
        if (member.nickname !== removeNickname)
          throw new ConflictException({ error: 'nickname-changed' });
        await manager.update(
          User,
          { id: member.id },
          { nickname: null, nicknameRemoved: true },
        );
        sameNickname.push(
          ...(await openIds(manager, id, {
            reportedId: member.id,
            source: In(['room', 'cheer']),
            nickname: removeNickname,
          })),
        );
      }

      await manager.update(
        Report,
        { id },
        {
          ...closing,
          removedBody: removeBody,
          removedNickname: removeNickname !== null,
        },
      );
      // 다른 관리자가 같은 때 먼저 닫은 신고는 덮어쓰지 않는다
      if (sameBody.length > 0)
        await manager.update(
          Report,
          { id: In(sameBody), closedAt: IsNull() },
          { ...closing, removedBody: true },
        );
      if (sameNickname.length > 0)
        await manager.update(
          Report,
          { id: In(sameNickname), closedAt: IsNull() },
          { ...closing, removedNickname: true },
        );

      const done = [
        removeBody && '글 지움',
        removeNickname !== null && '닉네임 지움',
      ].filter(Boolean);
      const others = sameBody.length + sameNickname.length;
      await this.accessLogs.record(
        {
          ...actor,
          action: 'reports.close',
          detail:
            `${id}번 신고: ${done.length > 0 ? done.join('·') : '조치 없음'}` +
            (others > 0 ? `, 같은 대상 ${others}건 함께` : ''),
          // 조치는 신고당한 회원에게만 한다
          userIds: report.reportedId === null ? [] : [report.reportedId],
        },
        manager,
      );
      return [id, ...sameBody, ...sameNickname].sort((a, b) => a - b);
    });
  }

  // 신고당한 회원이 받은 신고 수
  private async history(
    manager: EntityManager,
    reportedId: number,
  ): Promise<{ total: number; open: number; removed: number }> {
    const counts = await manager
      .createQueryBuilder(Report, 'report')
      .select('COUNT(*)', 'total')
      .addSelect('COALESCE(SUM(report.closedAt IS NULL), 0)', 'open')
      .addSelect(
        'COALESCE(SUM(report.removedBody OR report.removedNickname), 0)',
        'removed',
      )
      .where('report.reportedId = :reportedId', { reportedId })
      // MySQL 드라이버는 COUNT·SUM 결과를 글자로 준다
      .getRawOne<{ total: string; open: string; removed: string }>();
    return {
      total: Number(counts?.total ?? 0),
      open: Number(counts?.open ?? 0),
      removed: Number(counts?.removed ?? 0),
    };
  }
}

// 처리할 신고 가운데 조건에 맞는 것의 번호(지금 처리하는 신고는 빼고)
async function openIds(
  manager: EntityManager,
  exceptId: number,
  where: FindOptionsWhere<Report>,
): Promise<number[]> {
  const rows = await manager.find(Report, {
    select: { id: true },
    where: { ...where, closedAt: IsNull(), id: Not(exceptId) },
  });
  return rows.map((row) => row.id);
}

// 신고한·신고당한 회원 번호(탈퇴로 빈 것은 빼고 겹치지 않게)
function memberIds(reports: Report[]): number[] {
  return [
    ...new Set(
      reports.flatMap((r) =>
        [r.reporterId, r.reportedId].filter((id) => id !== null),
      ),
    ),
  ];
}

function toRow(report: Report): ReportListRow {
  return {
    id: report.id,
    createdAt: report.createdAt.toISOString(),
    source: report.source,
    reason: report.reason,
    reporterId: report.reporterId,
    reportedId: report.reportedId,
    closedAt: report.closedAt?.toISOString() ?? null,
    closedBy: report.closedBy,
    removedBody: report.removedBody,
    removedNickname: report.removedNickname,
  };
}
