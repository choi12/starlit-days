// 로그인한 관리자가 접속기록을 점검하는 엔드포인트. 관리자 주소의 /api/admin/access-logs로 들어온다
import {
  BadRequestException,
  Controller,
  Get,
  Ip,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ACCESS_LOG_PAGE_SIZE,
  type AccessLogRow,
  AccessLogsService,
} from '../access-logs/access-logs.service.js';
import {
  AdminSessionGuard,
  CurrentAdmin,
} from '../admin-auth/admin-session.guard.js';
import type { SessionAdmin } from '../admin-auth/admin-sessions.service.js';
import { SameOriginGuard } from '../admin-auth/same-origin.guard.js';
import { describeRange, parseRange } from '../admin-stats/date-range.js';
import { parsePage } from '../common/page.js';

@Controller('admin/access-logs')
@UseGuards(SameOriginGuard, AdminSessionGuard)
export class AdminAccessLogsController {
  constructor(private readonly accessLogs: AccessLogsService) {}

  // 기간은 채널 지표와 같은 한국 시간 날짜다. 기록을 본 일도 남긴다
  @Get()
  async list(
    @Query() query: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{
    rows: AccessLogRow[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const range = parseRange(query);
    if (!range) throw new BadRequestException({ error: 'invalid-range' });
    const page = parsePage(query);
    if (page === null) throw new BadRequestException({ error: 'invalid-page' });
    const result = await this.accessLogs.list(range, page);
    await this.accessLogs.record({
      admin,
      ip,
      action: 'access-logs.view',
      detail: `${describeRange(query)}, ${page}쪽`,
    });
    return { ...result, page, pageSize: ACCESS_LOG_PAGE_SIZE };
  }
}
