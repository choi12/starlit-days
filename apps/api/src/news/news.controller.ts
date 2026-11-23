// 로그인한 회원이 받은 소식(놀러 온 이웃 수, 응원한 이웃)을 보고 본 시각을 남기는 엔드포인트. 공개 api 주소의 /me/news로 들어온다
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Put,
  UseGuards,
} from '@nestjs/common';
import type { News } from '@starlit-days/shared';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { NewsService } from './news.service.js';

// 소식 목록 응답의 latest(ISO 8601, UTC) 그대로다
const seenBody = z.object({ latest: z.iso.datetime() });

@Controller('me/news')
@UseGuards(UserSessionGuard)
export class NewsController {
  constructor(private readonly news: NewsService) {}

  // 보기만 하고 본 시각은 남기지 않는다. 앱이 받은 목록의 latest로 따로 남긴다
  @Get()
  list(@CurrentUserId() userId: number): Promise<News> {
    return this.news.list(userId);
  }

  // 목록을 받은 뒤 들어온 소식이 본 것으로 묻히지 않게, 지금이 아니라 앱이 본 목록의 가장 늦은 소식 시각을 남긴다
  @Put('seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  async seen(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { latest } = parseBody(seenBody, body);
    await this.news.markSeen(userId, new Date(latest));
  }
}
