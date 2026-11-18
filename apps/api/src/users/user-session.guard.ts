// Authorization: Bearer 토큰이 살아 있는 앱 세션이고 정지 중이 아닌 회원의 요청만 통과시키고, 그 회원 번호를 핸들러에 넘긴다
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { IncomingMessage } from 'node:http';
import { UserSessionsService } from './user-sessions.service.js';

type UserRequest = IncomingMessage & { userId?: number };

// 인증 방식 이름은 대소문자를 가리지 않는다(RFC 9110 11.1). 토큰은 base64url이다(common/tokens.ts)
export function readBearerToken(header: string | undefined): string | null {
  return /^bearer ([A-Za-z0-9_-]{1,64})$/i.exec(header ?? '')?.[1] ?? null;
}

const ALLOW_SUSPENDED = 'allowSuspended';

// 정지 중인 회원도 부를 수 있는 핸들러(내 정보, 계정 삭제)에 붙인다
export const AllowSuspended = () => SetMetadata(ALLOW_SUSPENDED, true);

@Injectable()
export class UserSessionGuard implements CanActivate {
  constructor(
    private readonly sessions: UserSessionsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<UserRequest>();
    const token = readBearerToken(request.headers.authorization);
    const session = token ? await this.sessions.findActive(token) : null;
    // 앱은 이 답을 받으면 구글로 화면 없이 다시 로그인한다
    if (!session) {
      throw new UnauthorizedException({ error: 'unauthenticated' });
    }
    // 앱은 이 답을 받으면 내 정보를 다시 받아 정지 화면으로 간다
    if (
      session.suspended &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_SUSPENDED, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      throw new ForbiddenException({ error: 'suspended' });
    }
    request.userId = session.userId;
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
