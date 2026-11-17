// 앱 회원이 받은 소식(이웃 방문 수와 응원) 목록과 새 소식 표시, 지난 방문 기록 지우기
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { noStore } from '../common/no-store.js';
import { UsersModule } from '../users/users.module.js';
import { NewsController } from './news.controller.js';
import { NewsService } from './news.service.js';

@Module({
  imports: [UsersModule],
  controllers: [NewsController],
  providers: [NewsService],
  // 내 방 응답이 새 소식 표시를 담고, 이웃 방 구경이 방문을 남긴 뒤 지난 기록을 지운다
  exports: [NewsService],
})
export class NewsModule implements NestModule {
  // 회원마다 다른 응답이라 저장하지 않게 한다
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(NewsController);
  }
}
