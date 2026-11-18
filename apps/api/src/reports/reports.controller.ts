// 로그인한 회원이 다른 회원의 닉네임이나 방명록 글을 신고하는 엔드포인트. 공개 api 주소의 /me/reports로 들어온다
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { REPORT_REASONS, type ReportReason } from '@starlit-days/shared';
import { z } from 'zod';
import { type MemberTarget, targetFields } from '../blocks/member-target.js';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { ReportsService } from './reports.service.js';

// 차단과 같은 자리 넷 가운데 하나에 사유를 더한다
const reason = z.enum(REPORT_REASONS);
const reportBody: z.ZodType<MemberTarget & { reason: ReportReason }> = z.union([
  z.strictObject({ ...targetFields.slot, reason }),
  z.strictObject({ ...targetFields.roomKey, reason }),
  z.strictObject({ ...targetFields.guestbookEntryId, reason }),
  z.strictObject({ ...targetFields.cheerId, reason }),
]);

@Controller('me/reports')
@UseGuards(UserSessionGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  // 처리 결과는 신고한 사람에게 알리지 않는다
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  report(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { reason: picked, ...target } = parseBody(reportBody, body);
    return this.reports.report(userId, target, picked);
  }
}
