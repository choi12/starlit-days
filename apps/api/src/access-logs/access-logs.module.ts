// 관리자 접속기록을 남기는 서비스. 관리자 기능 모듈들이 가져다 쓴다
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessLogsService } from './access-logs.service.js';
import { AdminAccessLog } from './admin-access-log.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([AdminAccessLog])],
  providers: [AccessLogsService],
  exports: [AccessLogsService],
})
export class AccessLogsModule {}
