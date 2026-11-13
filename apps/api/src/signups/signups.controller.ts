// 소개 사이트의 사전 신청을 받는 엔드포인트
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { isDemoEmail, parseSignup } from '@starlit-days/shared';
import type { Env } from '../config/env.js';
import { SignupsService } from './signups.service.js';

// 사이트 폼은 { ok }를 읽고, 실패하면 error 값으로 안내 문구를 고른다
@Controller('signups')
export class SignupsController {
  constructor(
    private readonly signups: SignupsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // 새 신청과 이미 있는 주소, 봇이 똑같이 200으로 끝나서 응답으로 신청 여부를 알 수 없다
  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@Body() body: unknown): Promise<{ ok: true }> {
    const parsed = parseSignup(body);
    if (!parsed.ok) {
      // 사람에게 보이지 않는 칸을 채운 봇에게는 저장하지 않고 성공처럼 답한다
      if ('bot' in parsed) return { ok: true };
      throw new BadRequestException({ ok: false, error: parsed.error });
    }
    if (
      this.config.get('SIGNUP_DEMO_ONLY', { infer: true }) &&
      !isDemoEmail(parsed.value.email)
    ) {
      throw new BadRequestException({ ok: false, error: 'demo' });
    }
    await this.signups.create(parsed.value);
    return { ok: true };
  }
}
