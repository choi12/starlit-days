// 로그인한 관리자의 회원 목록·상세와 정지·정지 풀기·계정 삭제 엔드포인트. 관리자 주소의 /api/admin/users…로 들어온다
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
import { REPORT_REASONS } from '@starlit-days/shared';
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
  AdminUsersService,
  type SuspendRequest,
  USER_PAGE_SIZE,
  type UserDetail,
  type UserListRow,
} from './admin-users.service.js';

// 어긴 이용 규칙 금지 행동. 신고 사유와 같은 목록이다
const reason = z.enum(REPORT_REASONS);

const suspendBody: z.ZodType<SuspendRequest> = z.strictObject({
  days: z.union([z.literal(7), z.literal(30)]),
  reason,
});

const deleteBody = z.strictObject({ reason });

function idOf(value: string): number {
  const id = parseId(value);
  if (id === null) throw new BadRequestException({ error: 'invalid-id' });
  return id;
}

@Controller('admin/users')
@UseGuards(SameOriginGuard, AdminSessionGuard)
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  async list(
    @Query() query: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{
    rows: UserListRow[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = parsePage(query);
    if (page === null) throw new BadRequestException({ error: 'invalid-page' });
    const result = await this.users.list(page, { admin, ip });
    return { ...result, page, pageSize: USER_PAGE_SIZE };
  }

  @Get(':id')
  async detail(
    @Param('id') id: string,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{ user: UserDetail }> {
    return { user: await this.users.detail(idOf(id), { admin, ip }) };
  }

  // 본문 { days: 7 | 30, reason }. 이미 정지 중이면 409 already-suspended다
  @Post(':id/suspensions')
  @HttpCode(HttpStatus.NO_CONTENT)
  async suspend(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<void> {
    await this.users.suspend(idOf(id), parseBody(suspendBody, body), {
      admin,
      ip,
    });
  }

  // 정지 중이 아니면 409 not-suspended다
  @Post(':id/suspensions/lift')
  @HttpCode(HttpStatus.NO_CONTENT)
  async lift(
    @Param('id') id: string,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<void> {
    await this.users.lift(idOf(id), { admin, ip });
  }

  // 본문 { reason }. 지우면 되돌릴 수 없고 1년 동안 같은 구글 계정으로 다시 가입할 수 없다
  @Post(':id/delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<void> {
    const { reason } = parseBody(deleteBody, body);
    await this.users.remove(idOf(id), reason, { admin, ip });
  }
}
