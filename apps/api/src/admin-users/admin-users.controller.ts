// 로그인한 관리자의 회원 목록 엔드포인트. 관리자 주소의 /api/admin/users로 들어온다
import {
  BadRequestException,
  Controller,
  Get,
  Ip,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AdminSessionGuard,
  CurrentAdmin,
} from '../admin-auth/admin-session.guard.js';
import type { SessionAdmin } from '../admin-auth/admin-sessions.service.js';
import { SameOriginGuard } from '../admin-auth/same-origin.guard.js';
import { parsePage } from '../common/page.js';
import {
  AdminUsersService,
  USER_PAGE_SIZE,
  type UserListRow,
} from './admin-users.service.js';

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
}
