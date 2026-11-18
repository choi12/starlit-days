// 앱이 보여 준 자리(이웃 방 주인, 방명록 글, 소식의 응원한 이웃)로 다른 회원의 닉네임이나 글을 신고받는다
import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ReportReason } from '@starlit-days/shared';
import { DataSource, type EntityManager, In, IsNull, MoreThan } from 'typeorm';
import { findMember, type MemberTarget } from '../blocks/member-target.js';
import { isDeadlock } from '../common/mysql-errors.js';
import { User } from '../users/user.entity.js';
import { Report, type ReportSource } from './report.entity.js';

// 한 회원이 24시간에 보낼 수 있는 신고 수
export const REPORT_DAILY_LIMIT = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ReportsService {
  constructor(private readonly dataSource: DataSource) {}

  // 신고할 때의 닉네임(글 신고는 글도)을 사본으로 남긴다. 처리 전인 같은 대상(같은 글, 또는 같은 회원의 같은 닉네임)을
  // 다시 신고하면 새 줄 없이 그대로 성공하고, 24시간에 REPORT_DAILY_LIMIT건을 넘으면 429다.
  // 웹 체험판의 체험 회원은 시연 이웃만 만나서 처리할 신고가 없으므로, 대상을 확인한 뒤 남기지 않고 성공한다
  async report(
    reporterId: number,
    target: MemberTarget,
    reason: ReportReason,
  ): Promise<void> {
    const now = new Date();
    await this.transaction(reporterId, async (manager, reporter) => {
      const { memberId, entry } = await findMember(manager, reporterId, target);
      if (reporter.villageId !== null) return;
      const member = await manager.findOne(User, {
        select: { id: true, nickname: true },
        where: { id: memberId },
      });
      // 가리킨 줄은 외래 키로 회원에 묶여 있어서, 없으면 방금 탈퇴했다
      if (!member) throw new NotFoundException({ error: 'not-found' });
      const source: ReportSource = entry
        ? 'guestbook'
        : 'cheerId' in target
          ? 'cheer'
          : 'room';
      const pending = await manager.existsBy(Report, {
        reporterId,
        closedAt: IsNull(),
        ...(entry
          ? { guestbookEntryId: entry.id }
          : {
              reportedId: memberId,
              source: In(['room', 'cheer']),
              nickname: member.nickname ?? IsNull(),
            }),
      });
      if (pending) return;
      const daily = await manager.countBy(Report, {
        reporterId,
        createdAt: MoreThan(new Date(now.getTime() - DAY_MS)),
      });
      if (daily >= REPORT_DAILY_LIMIT)
        throw new HttpException(
          { error: 'daily-limit' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      await manager.insert(Report, {
        reporterId,
        reportedId: memberId,
        source,
        reason,
        nickname: member.nickname,
        body: entry?.body ?? null,
        guestbookEntryId: entry?.id ?? null,
        createdAt: now,
      });
    });
  }

  // 신고는 신고한 사람의 회원 행을 쓰기 잠금으로 읽어 한 회원의 요청끼리 차례로 돈다(READ COMMITTED라 잠금을 얻은 뒤
  // 합치기·세기가 먼저 끝난 요청의 신고를 본다). 신고당한 회원이 같은 때 자기 회원 행을 잠그고 내 회원 행을 외래 키로
  // 가리키면(내 방에 방명록 쓰기 등) 두 외래 키 검사의 공유 잠금이 엇갈려 교착이 날 수 있어서, 그때는 처음부터 한 번 다시 한다
  private async transaction<T>(
    userId: number,
    work: (manager: EntityManager, user: User) => Promise<T>,
  ): Promise<T> {
    const run = () =>
      this.dataSource.transaction('READ COMMITTED', async (manager) => {
        const user = await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        // 세션 검사 뒤 계정이 지워진 요청
        if (!user)
          throw new UnauthorizedException({ error: 'unauthenticated' });
        return work(manager, user);
      });
    try {
      return await run();
    } catch (error) {
      if (!isDeadlock(error)) throw error;
      return run();
    }
  }
}
