// 로그인한 관리자에게 채널별 세션·신청 수를 주는 엔드포인트. 관리자 주소의 /api/admin/stats로 들어온다
import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminSessionGuard } from '../admin-auth/admin-session.guard.js';
import { SameOriginGuard } from '../admin-auth/same-origin.guard.js';
import type { Env } from '../config/env.js';
import { AdminStatsService } from './admin-stats.service.js';
import type { ChannelStats } from './channel-stats.js';
import { parseRange } from './date-range.js';

@Controller('admin/stats')
@UseGuards(SameOriginGuard, AdminSessionGuard)
export class AdminStatsController {
  private readonly siteOrigin: string;

  constructor(
    private readonly stats: AdminStatsService,
    config: ConfigService<Env, true>,
  ) {
    this.siteOrigin = config.get('SITE_ORIGIN', { infer: true });
  }

  // 관리자 화면은 siteOrigin으로 채널별 배포 링크를 만든다
  @Get()
  async channelStats(
    @Query() query: unknown,
  ): Promise<ChannelStats & { siteOrigin: string }> {
    const range = parseRange(query);
    if (!range) throw new BadRequestException({ error: 'invalid-range' });
    return {
      siteOrigin: this.siteOrigin,
      ...(await this.stats.channelStats(range)),
    };
  }
}
