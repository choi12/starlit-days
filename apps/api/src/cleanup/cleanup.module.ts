// 기한이 지난 기록을 한 시간마다 지우는 정리. 각 기능 모듈의 지우기를 부른다
import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NewsModule } from '../news/news.module.js';
import { UsersModule } from '../users/users.module.js';
import { CleanupService } from './cleanup.service.js';

@Module({
  imports: [UsersModule, NewsModule, DemoModule, FriendsModule],
  providers: [CleanupService],
})
export class CleanupModule {}
