// 관리자 패스키 등록·로그인과 세션
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AccessLogsModule } from '../access-logs/access-logs.module.js';
import { AdminAuthController } from './admin-auth.controller.js';
import { Admin } from './admin.entity.js';
import { AdminEnrollment } from './admin-enrollment.entity.js';
import { AdminLoginChallenge } from './admin-login-challenge.entity.js';
import { AdminPasskey } from './admin-passkey.entity.js';
import { AdminSession } from './admin-session.entity.js';
import { AdminSessionsService } from './admin-sessions.service.js';
import { PasskeysService } from './passkeys.service.js';

// 세션·명단을 담은 관리자 api 응답을 브라우저나 중간 서버가 저장하지 않게 한다(OWASP: 민감한 응답)
function noStore(
  _req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Admin,
      AdminPasskey,
      AdminSession,
      AdminEnrollment,
      AdminLoginChallenge,
    ]),
    AccessLogsModule,
  ],
  controllers: [AdminAuthController],
  providers: [AdminSessionsService, PasskeysService],
  // 다른 관리자 모듈이 AdminSessionGuard를 쓴다
  exports: [AdminSessionsService],
})
export class AdminAuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes('admin/{*path}');
  }
}
