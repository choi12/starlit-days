// 앱의 구글 로그인·가입·로그아웃 엔드포인트. 공개 api 주소의 /auth/…로 들어온다
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { GoogleIdTokenVerifier } from './google-id-token.verifier.js';
import { readBearerToken } from './user-session.guard.js';
import { UserSessionsService } from './user-sessions.service.js';
import { UsersService } from './users.service.js';

// 구글 ID 토큰은 1~2KB다. 서명 검증 전에 터무니없이 긴 값을 거른다
const idToken = z.string().min(1).max(8192);
const loginBody = z.object({ idToken });
// 가입 화면의 「만 14세 이상」 체크. 체크하지 않으면 앱이 보내지 않는다
const signupBody = z.object({ idToken, ageConfirmed: z.literal(true) });

export type AuthResult =
  { status: 'signed-in'; token: string } | { status: 'signup-required' };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly verifier: GoogleIdTokenVerifier,
    private readonly users: UsersService,
    private readonly sessions: UserSessionsService,
  ) {}

  // 회원이 아니면 저장하지 않고 가입이 필요하다고만 답한다. 앱은 14세 확인 화면을 보인 뒤 같은 토큰으로 가입한다
  @Post('google')
  @HttpCode(HttpStatus.OK)
  async google(@Body() body: unknown): Promise<AuthResult> {
    const subject = await this.verify(parseBody(loginBody, body).idToken);
    const token = await this.users.loginWithGoogle(subject);
    return token
      ? { status: 'signed-in', token }
      : { status: 'signup-required' };
  }

  @Post('google/signup')
  @HttpCode(HttpStatus.OK)
  async googleSignup(@Body() body: unknown): Promise<AuthResult> {
    const subject = await this.verify(parseBody(signupBody, body).idToken);
    return {
      status: 'signed-in',
      token: await this.users.signupWithGoogle(subject),
    };
  }

  // 세션이 없거나 이미 끝났어도 같은 답이라, 앱은 결과와 상관없이 기기의 토큰을 지운다
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Headers('authorization') authorization: string | undefined,
  ): Promise<void> {
    const token = readBearerToken(authorization);
    if (token) await this.sessions.revoke(token);
  }

  private async verify(token: string): Promise<string> {
    const subject = await this.verifier.verify(token);
    if (!subject) throw new UnauthorizedException({ error: 'invalid-token' });
    return subject;
  }
}
