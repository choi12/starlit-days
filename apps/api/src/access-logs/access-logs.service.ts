// 관리자 접속기록을 남기고 기간별로 읽는다(개인정보의 안전성 확보조치 기준 제8조)
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { AccessAction } from '@starlit-days/shared';
import type { EntityManager, Repository } from 'typeorm';
import type { SessionAdmin } from '../admin-auth/admin-sessions.service.js';
import type { TimeRange } from '../admin-stats/date-range.js';
import { AdminAccessLog } from './admin-access-log.entity.js';

export const ACCESS_LOG_PAGE_SIZE = 50;

export type AccessEntry = {
  admin: SessionAdmin;
  ip: string | undefined;
  action: AccessAction;
  detail?: string;
  signupIds?: number[];
  userIds?: number[];
};

// 접속기록의 누가·어디서
export type Actor = Pick<AccessEntry, 'admin' | 'ip'>;

export type AccessLogRow = {
  id: string;
  createdAt: string;
  adminName: string;
  ip: string;
  action: string;
  detail: string | null;
  signupIds: number[];
  userIds: number[];
};

@Injectable()
export class AccessLogsService {
  constructor(
    @InjectRepository(AdminAccessLog)
    private readonly logs: Repository<AdminAccessLog>,
  ) {}

  // 남기지 못하면 오류를 던진다. 부르는 쪽은 기록을 남긴 뒤에 정보를 내보내고,
  // 명단을 바꾸는 일은 manager로 같은 트랜잭션에 넣어 기록 없이 바뀌지 않게 한다
  async record(entry: AccessEntry, manager?: EntityManager): Promise<void> {
    const logs = manager?.getRepository(AdminAccessLog) ?? this.logs;
    await logs.insert({
      createdAt: new Date(),
      adminId: entry.admin.id,
      adminName: entry.admin.name,
      ip: entry.ip ?? '',
      action: entry.action,
      detail: entry.detail ?? null,
      signupIds: entry.signupIds ?? [],
      userIds: entry.userIds ?? [],
    });
  }

  // 최근 것부터 한 쪽씩. page는 1부터
  async list(
    { start, end }: TimeRange,
    page: number,
  ): Promise<{ rows: AccessLogRow[]; total: number }> {
    const query = this.logs
      .createQueryBuilder('log')
      .orderBy('log.id', 'DESC')
      .skip((page - 1) * ACCESS_LOG_PAGE_SIZE)
      .take(ACCESS_LOG_PAGE_SIZE);
    if (start) query.andWhere('log.createdAt >= :start', { start });
    if (end) query.andWhere('log.createdAt < :end', { end });
    const [logs, total] = await query.getManyAndCount();
    return {
      rows: logs.map((log) => ({
        id: log.id,
        createdAt: log.createdAt.toISOString(),
        adminName: log.adminName,
        ip: log.ip,
        action: log.action,
        detail: log.detail,
        signupIds: log.signupIds,
        userIds: log.userIds,
      })),
      total,
    };
  }
}
