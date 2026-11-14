// 관리자 화면의 접속기록 점검
import { Module } from '@nestjs/common';
import { AccessLogsModule } from '../access-logs/access-logs.module.js';
import { AdminAuthModule } from '../admin-auth/admin-auth.module.js';
import { AdminAccessLogsController } from './admin-access-logs.controller.js';

@Module({
  imports: [AdminAuthModule, AccessLogsModule],
  controllers: [AdminAccessLogsController],
})
export class AdminAccessLogsModule {}
