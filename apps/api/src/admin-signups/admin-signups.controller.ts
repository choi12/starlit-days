// 로그인한 관리자의 신청 명단 엔드포인트. 관리자 주소의 /api/admin/signups…로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  AdminSessionGuard,
  CurrentAdmin,
} from '../admin-auth/admin-session.guard.js';
import type { SessionAdmin } from '../admin-auth/admin-sessions.service.js';
import { SameOriginGuard } from '../admin-auth/same-origin.guard.js';
import { parseId, parsePage } from '../common/page.js';
import {
  AdminSignupsService,
  SIGNUP_PAGE_SIZE,
  type SignupDetail,
  type SignupListRow,
} from './admin-signups.service.js';

// 주소는 주소창·접속 기록에 남지 않게 쿼리가 아니라 본문으로 받는다
const searchBody = z.object({ email: z.string().min(1).max(254) });

function idOf(value: string): number {
  const id = parseId(value);
  if (id === null) throw new BadRequestException({ error: 'invalid-id' });
  return id;
}

@Controller('admin/signups')
@UseGuards(SameOriginGuard, AdminSessionGuard)
export class AdminSignupsController {
  constructor(private readonly signups: AdminSignupsService) {}

  @Get()
  async list(
    @Query() query: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{
    rows: SignupListRow[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = parsePage(query);
    if (page === null) throw new BadRequestException({ error: 'invalid-page' });
    const result = await this.signups.list(page, { admin, ip });
    return { ...result, page, pageSize: SIGNUP_PAGE_SIZE };
  }

  // 없으면 signup이 null이다
  @Post('search')
  @HttpCode(HttpStatus.OK)
  async search(
    @Body() body: unknown,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{ signup: SignupDetail | null }> {
    const parsed = searchBody.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException({ error: 'invalid-body' });
    return {
      signup: await this.signups.findByEmail(parsed.data.email, { admin, ip }),
    };
  }

  @Post(':id/unsubscribe')
  @HttpCode(HttpStatus.OK)
  async unsubscribe(
    @Param('id') id: string,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<{ signup: SignupDetail }> {
    const signup = await this.signups.unsubscribe(idOf(id), { admin, ip });
    if (!signup) throw new NotFoundException({ error: 'not-found' });
    return { signup };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @CurrentAdmin() admin: SessionAdmin,
    @Ip() ip: string,
  ): Promise<void> {
    if (!(await this.signups.remove(idOf(id), { admin, ip }))) {
      throw new NotFoundException({ error: 'not-found' });
    }
  }
}
