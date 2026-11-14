// 관리자 화면의 신청 명단
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessLogsModule } from '../access-logs/access-logs.module.js';
import { AdminAuthModule } from '../admin-auth/admin-auth.module.js';
import { Signup } from '../signups/signup.entity.js';
import { AdminSignupsController } from './admin-signups.controller.js';
import { AdminSignupsService } from './admin-signups.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Signup]),
    AdminAuthModule,
    AccessLogsModule,
  ],
  controllers: [AdminSignupsController],
  providers: [AdminSignupsService],
})
export class AdminSignupsModule {}
