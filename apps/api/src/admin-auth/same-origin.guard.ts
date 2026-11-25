// 관리자 api의 상태를 바꾸는 요청은 관리자 화면(동일 출처)에서 온 것만 받는다(위조 요청 방어)
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import type { Env } from '../config/env.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// OWASP CSRF 지침대로 Sec-Fetch-Site를 먼저 보고, 그 헤더를 보내지 않는 브라우저는 Origin을 본다.
// 둘 다 없으면 동일 출처라는 증거가 없어 거절한다. SameSite 쿠키는 소개 사이트 같은 형제 호스트의 요청을 막지 못한다
export function isSameOriginRequest(
  headers: IncomingHttpHeaders,
  origin: string,
): boolean {
  const site = headers['sec-fetch-site'];
  if (site !== undefined) return site === 'same-origin';
  return headers.origin === origin;
}

@Injectable()
export class SameOriginGuard implements CanActivate {
  private readonly origin: string;

  constructor(config: ConfigService<Env, true>) {
    this.origin = config.get('ADMIN_ORIGIN', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    if (SAFE_METHODS.has(request.method ?? '')) return true;
    if (!isSameOriginRequest(request.headers, this.origin)) {
      throw new ForbiddenException({ error: 'cross-origin' });
    }
    return true;
  }
}
