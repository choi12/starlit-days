// 관리자 화면의 앱 회원 목록·상세와 정지·정지 풀기·계정 삭제
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessLogsModule } from '../access-logs/access-logs.module.js';
import { AdminAuthModule } from '../admin-auth/admin-auth.module.js';
import { User } from '../users/user.entity.js';
import { UserIdentity } from '../users/user-identity.entity.js';
import { UserRuleAgreement } from '../users/user-rule-agreement.entity.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserIdentity, UserRuleAgreement]),
    AdminAuthModule,
    AccessLogsModule,
  ],
  controllers: [AdminUsersController],
  providers: [AdminUsersService],
})
export class AdminUsersModule {}
