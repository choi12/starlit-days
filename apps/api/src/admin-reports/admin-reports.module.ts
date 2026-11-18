// 관리자 화면의 신고 목록·상세·처리
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessLogsModule } from '../access-logs/access-logs.module.js';
import { AdminAuthModule } from '../admin-auth/admin-auth.module.js';
import { Report } from '../reports/report.entity.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { AdminReportsService } from './admin-reports.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Report]),
    AdminAuthModule,
    AccessLogsModule,
  ],
  controllers: [AdminReportsController],
  providers: [AdminReportsService],
})
export class AdminReportsModule {}
