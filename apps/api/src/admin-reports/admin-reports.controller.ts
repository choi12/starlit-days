// 로그인한 관리자의 신고 목록·상세·처리 엔드포인트. 관리자 주소의 /api/admin/reports…로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { NAME_MAX_LENGTH } from '@starlit-days/pixel-art';
import { z } from 'zod';
import {
  AdminSessionGuard,
  CurrentAdmin,
} from '../admin-auth/admin-session.guard.js';
import type { SessionAdmin } from '../admin-auth/admin-sessions.service.js';
import { SameOriginGuard } from '../admin-auth/same-origin.guard.js';
import { parseBody } from '../common/parse-body.js';
import { parseId, parsePage } from '../common/page.js';
import {
  AdminReportsService,
  type CloseRequest,
  REPORT_PAGE_SIZE,
  type ReportDetail,
  type ReportListRow,
  type ReportStatus,
} from './admin-reports.service.js';

const statusQuery = z.object({
  status: z.enum(['open', 'closed']).default('open'),
});

const closeBody: z.ZodType<CloseRequest> = z.strictObject({
  removeBody: z.boolean(),
  removeNickname: z.string().min(1).max(NAME_MAX_LENGTH).nullable(),
});

function idOf(value: string): number {
  const id = parseId(value);
  if (id === null) throw new BadRequestException({ error: 'invalid-id' });
  return id;
}

@Controller('admin/reports')
@UseGuards(SameOriginGuard, AdminSessionGuard)
export class AdminReportsController {
  constructor(private readonly reports: AdminReportsService) {}

  // ?status=open(기본, 처리할 신고)|closed(처리한 신고)&page=
  @Get()
  async list(
    @Query() query: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{
    status: ReportStatus;
    rows: ReportListRow[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = parsePage(query);
    if (page === null) throw new BadRequestException({ error: 'invalid-page' });
    const parsed = statusQuery.safeParse(query);
    if (!parsed.success)
      throw new BadRequestException({ error: 'invalid-status' });
    const { status } = parsed.data;
    const result = await this.reports.list(status, page, { admin, ip });
    return { status, ...result, page, pageSize: REPORT_PAGE_SIZE };
  }

  @Get(':id')
  async detail(
    @Param('id') id: string,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{ report: ReportDetail }> {
    return { report: await this.reports.detail(idOf(id), { admin, ip }) };
  }

  // 같이 닫은 신고까지 닫은 신고 번호를 준다
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  async close(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{ closedIds: number[] }> {
    const closedIds = await this.reports.close(
      idOf(id),
      parseBody(closeBody, body),
      { admin, ip },
    );
    return { closedIds };
  }
}
