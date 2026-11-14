// 앱 회원의 구글 로그인·가입·세션, 내 정보, 계정 삭제
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { AuthController } from './auth.controller.js';
import { GoogleIdTokenVerifier } from './google-id-token.verifier.js';
import { MeController } from './me.controller.js';
import { User } from './user.entity.js';
import { UserIdentity } from './user-identity.entity.js';
import { UserSession } from './user-session.entity.js';
import { UserSessionsService } from './user-sessions.service.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserIdentity, UserSession])],
  controllers: [AuthController, MeController],
  providers: [GoogleIdTokenVerifier, UserSessionsService, UsersService],
})
export class UsersModule implements NestModule {
  // 세션 토큰과 내 정보를 담은 응답
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes('auth/{*path}', 'me');
  }
}
