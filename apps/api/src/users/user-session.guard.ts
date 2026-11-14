// Authorization: Bearer 토큰이 살아 있는 앱 세션인 요청만 통과시키고, 그 회원 번호를 핸들러에 넘긴다
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { UserSessionsService } from './user-sessions.service.js';

type UserRequest = IncomingMessage & { userId?: number };

// 인증 방식 이름은 대소문자를 가리지 않는다(RFC 9110 11.1). 토큰은 base64url이다(common/tokens.ts)
export function readBearerToken(header: string | undefined): string | null {
  return /^bearer ([A-Za-z0-9_-]{1,64})$/i.exec(header ?? '')?.[1] ?? null;
}

@Injectable()
export class UserSessionGuard implements CanActivate {
  constructor(private readonly sessions: UserSessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<UserRequest>();
    const token = readBearerToken(request.headers.authorization);
    const userId = token ? await this.sessions.findActive(token) : null;
    // 앱은 이 답을 받으면 구글로 화면 없이 다시 로그인한다
    if (userId === null) {
      throw new UnauthorizedException({ error: 'unauthenticated' });
    }
    request.userId = userId;
    return true;
  }
}

// UserSessionGuard를 거친 핸들러에서 로그인한 회원 번호를 받는다
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number => {
    const { userId } = context.switchToHttp().getRequest<UserRequest>();
    if (userId === undefined) {
      throw new Error('UserSessionGuard 없이 CurrentUserId를 썼다');
    }
    return userId;
  },
);
