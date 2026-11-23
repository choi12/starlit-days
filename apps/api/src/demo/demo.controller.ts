// 앱 웹 체험판의 「체험해 보기」 엔드포인트. 공개 api 주소의 /demo/…로 들어온다
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { DemoSession } from '@starlit-days/shared';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { daySettingsBody } from '../users/day-settings.js';
import { DemoService } from './demo.service.js';

// 방문자 기기의 시간대. 미리 채우는 기록의 날짜를 그 시간대의 오늘로 센다
const startBody = z.object({ timeZone: daySettingsBody.shape.timeZone });

@Controller('demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  // 설정(DEMO_ENABLED)이 꺼져 있으면 404, 서버 전체의 24시간 한도를 넘으면 429 demo-busy다.
  // 마을 하나가 몇백 줄이라 IP 하나가 1시간에 10번까지 만든다(같은 사무실 IP로 여럿이 열어 볼 때를 생각했다)
  @Post('sessions')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  async start(@Body() body: unknown): Promise<DemoSession> {
    const { timeZone } = parseBody(startBody, body);
    return { token: await this.demo.start(timeZone) };
  }
}
