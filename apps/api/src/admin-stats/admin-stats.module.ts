// 관리자 화면의 채널별 지표
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessLogsModule } from '../access-logs/access-logs.module.js';
import { AdminAuthModule } from '../admin-auth/admin-auth.module.js';
import { Signup } from '../signups/signup.entity.js';
import { Visit } from '../visits/visit.entity.js';
import { AdminStatsController } from './admin-stats.controller.js';
import { AdminStatsService } from './admin-stats.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Visit, Signup]),
    AdminAuthModule,
    AccessLogsModule,
  ],
  controllers: [AdminStatsController],
  providers: [AdminStatsService],
})
export class AdminStatsModule {}
