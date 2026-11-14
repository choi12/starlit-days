// 관리자 패스키 등록·로그인·로그아웃과 로그인한 관리자 정보를 주는 엔드포인트. 관리자 주소의 /api/admin/…으로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Cookies,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { Throttle } from '@nestjs/throttler';
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { AccessLogsService } from '../access-logs/access-logs.service.js';
import type { Env } from '../config/env.js';
import { AdminSessionGuard, CurrentAdmin } from './admin-session.guard.js';
import {
  AdminSessionsService,
  type SessionAdmin,
} from './admin-sessions.service.js';
import {
  cookieOptions,
  LOGIN_CHALLENGE_COOKIE,
  SESSION_COOKIE,
} from './cookies.js';
import { LOGIN_CHALLENGE_TTL_MS, PasskeysService } from './passkeys.service.js';
import { SameOriginGuard } from './same-origin.guard.js';

// 응답의 나머지 칸은 SimpleWebAuthn이 검증한다. 자격 증명 ID는 DB에서 찾기 전에 길이를 본다
const credentialResponse = z.looseObject({ id: z.string().min(1).max(1364) });
const token = z.string().min(1).max(64);
const enrollmentOptionsBody = z.object({ token });
const enrollBody = z.object({ token, response: credentialResponse });
const loginBody = z.object({ response: credentialResponse });

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new BadRequestException({ error: 'invalid-body' });
  return parsed.data;
}

// 패스키 확인을 거치는 요청은 IP 하나가 1분에 10번까지
const authThrottle = { default: { limit: 10, ttl: 60_000 } };

@Controller('admin')
@UseGuards(SameOriginGuard)
export class AdminAuthController {
  private readonly demo: boolean;

  constructor(
    private readonly passkeys: PasskeysService,
    private readonly sessions: AdminSessionsService,
    private readonly adapterHost: HttpAdapterHost,
    private readonly accessLogs: AccessLogsService,
    config: ConfigService<Env, true>,
  ) {
    this.demo = config.get('SIGNUP_DEMO_ONLY', { infer: true });
  }

  @Post('enrollment/options')
  @HttpCode(HttpStatus.OK)
  @Throttle(authThrottle)
  async enrollmentOptions(
    @Body() body: unknown,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const { token } = parseBody(enrollmentOptionsBody, body);
    const options = await this.passkeys.enrollmentOptions(token);
    if (!options) throw new BadRequestException({ error: 'invalid-link' });
    return options;
  }

  @Post('enrollment')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(authThrottle)
  async enroll(@Body() body: unknown, @Ip() ip: string): Promise<void> {
    const { token, response } = parseBody(enrollBody, body);
    const enrolled = await this.passkeys.enroll(
      token,
      response as unknown as RegistrationResponseJSON,
      ip,
    );
    if (!enrolled)
      throw new BadRequestException({ error: 'enrollment-failed' });
  }

  @Post('login/options')
  @HttpCode(HttpStatus.OK)
  @Throttle(authThrottle)
  async loginOptions(
    @Res({ passthrough: true }) res: ServerResponse,
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const { options, token } = await this.passkeys.loginOptions();
    this.adapterHost.httpAdapter.setCookie(res, LOGIN_CHALLENGE_COOKIE, token, {
      ...cookieOptions,
      maxAge: LOGIN_CHALLENGE_TTL_MS / 1000,
    });
    return options;
  }

  @Post('login')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(authThrottle)
  async login(
    @Body() body: unknown,
    @Cookies(LOGIN_CHALLENGE_COOKIE) challengeToken: string | undefined,
    @Cookies(SESSION_COOKIE) previousSession: string | undefined,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: ServerResponse,
  ): Promise<void> {
    const { response } = parseBody(loginBody, body);
    const { httpAdapter } = this.adapterHost;
    httpAdapter.clearCookie(res, LOGIN_CHALLENGE_COOKIE, cookieOptions);
    const adminId = await this.passkeys.login(
      challengeToken,
      response as unknown as AuthenticationResponseJSON,
    );
    if (adminId === null) {
      throw new UnauthorizedException({ error: 'login-failed' });
    }
    // 로그인 전 세션이 남아 있으면 끝내고 늘 새 토큰을 준다(세션 고정 방어)
    if (previousSession) await this.sessions.revoke(previousSession);
    const sessionToken = await this.sessions.create(adminId);
    // 기록을 남기지 못하면 쿠키를 주지 않는다. 만든 세션은 쓰이지 않고 쉬는 시간이 지나 지워진다
    const admin = await this.sessions.findActive(sessionToken);
    if (!admin) throw new UnauthorizedException({ error: 'login-failed' });
    await this.accessLogs.record({ admin, ip, action: 'login' });
    httpAdapter.setCookie(res, SESSION_COOKIE, sessionToken, cookieOptions);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Cookies(SESSION_COOKIE) sessionToken: string | undefined,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: ServerResponse,
  ): Promise<void> {
    if (sessionToken) {
      // 끝난 세션의 로그아웃은 접속이 아니라서 남기지 않는다. 기록에 실패해도 세션은 끝나 있게 먼저 지운다
      const admin = await this.sessions.findActive(sessionToken);
      await this.sessions.revoke(sessionToken);
      if (admin) await this.accessLogs.record({ admin, ip, action: 'logout' });
    }
    this.adapterHost.httpAdapter.clearCookie(
      res,
      SESSION_COOKIE,
      cookieOptions,
    );
  }

  // demo는 신청을 예시 주소로만 받는 시연 모드인지다. 관리자 화면은 로그인한 화면마다 시연 모드 띠를 띄운다
  @Get('me')
  @UseGuards(AdminSessionGuard)
  me(@CurrentAdmin() admin: SessionAdmin): { name: string; demo: boolean } {
    return { name: admin.name, demo: this.demo };
  }
}
