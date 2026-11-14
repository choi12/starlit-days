// 살아 있는 관리자 세션이 있는 요청만 통과시키고, 그 관리자를 핸들러에 넘긴다
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import {
  AdminSessionsService,
  type SessionAdmin,
} from './admin-sessions.service.js';
import { readCookie, SESSION_COOKIE } from './cookies.js';

type AdminRequest = IncomingMessage & { admin?: SessionAdmin };

@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(private readonly sessions: AdminSessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const admin = token ? await this.sessions.findActive(token) : null;
    if (!admin) throw new UnauthorizedException({ error: 'unauthenticated' });
    request.admin = admin;
    return true;
  }
}

// AdminSessionGuard를 거친 핸들러에서 로그인한 관리자를 받는다
export const CurrentAdmin = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionAdmin => {
    const { admin } = context.switchToHttp().getRequest<AdminRequest>();
    if (!admin) throw new Error('AdminSessionGuard 없이 CurrentAdmin을 썼다');
    return admin;
  },
);
