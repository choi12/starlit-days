// 앱 회원의 구글 로그인·가입·세션, 내 정보, 나·펫 모습, 펫 이름, 닉네임·이용 규칙 동의, 하루 시각, 계정 삭제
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
import { UserAvatar } from './user-avatar.entity.js';
import { UserPetName } from './user-pet-name.entity.js';
import { UserRuleAgreement } from './user-rule-agreement.entity.js';
import { User } from './user.entity.js';
import { UserIdentity } from './user-identity.entity.js';
import { UserSession } from './user-session.entity.js';
import { UserSessionsService } from './user-sessions.service.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserIdentity,
      UserSession,
      UserAvatar,
      UserPetName,
      UserRuleAgreement,
    ]),
  ],
  controllers: [AuthController, MeController],
  providers: [GoogleIdTokenVerifier, UserSessionsService, UsersService],
  // 다른 모듈의 회원 api가 UserSessionGuard를 쓴다
  exports: [UserSessionsService],
})
export class UsersModule implements NestModule {
  // 세션 토큰과 내 정보를 담은 응답
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes('auth/{*path}', 'me');
  }
}
