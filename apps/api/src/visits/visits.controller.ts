// 소개 사이트가 탭에서 처음 열릴 때 보내는 유입 경로 값(UTM)으로 방문을 세는 엔드포인트
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { parseUtm } from '@starlit-days/shared';
import { isbot } from 'isbot';
import { VisitsService } from './visits.service.js';

// 본문은 { utm_source, utm_medium, utm_campaign, utm_content }이고, 값이 없으면 UTM 없이 들어온 방문이다
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  // 세지 않는 요청에도 똑같이 204로 답해서 응답으로 세었는지 알 수 없다
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async create(
    @Body() body: unknown,
    @Headers('user-agent') userAgent: string | undefined,
  ): Promise<void> {
    // 검색 로봇·자동화 브라우저는 세지 않는다. 브라우저는 늘 User-Agent를 보내므로 없는 요청도 세지 않는다
    if (!userAgent || isbot(userAgent)) return;
    await this.visits.create(parseUtm(body));
  }
}
