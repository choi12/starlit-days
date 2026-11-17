// 앱 회원이 이웃 방에 남기는 방명록(글 목록, 쓰기, 지우기)
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { NewsModule } from '../news/news.module.js';
import { UsersModule } from '../users/users.module.js';
import { GuestbookEntry } from './guestbook-entry.entity.js';
import { GuestbookController } from './guestbook.controller.js';
import { GuestbookService } from './guestbook.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([GuestbookEntry]),
    UsersModule,
    NewsModule,
  ],
  controllers: [GuestbookController],
  providers: [GuestbookService],
  // 이웃 방 구경이 칸 번호로 그 이웃의 방명록을 보이고 글을 남기고, 내 방 응답이 새 글 표시를 담는다
  exports: [GuestbookService],
})
export class GuestbookModule implements NestModule {
  // 회원마다 다른 응답이라 저장하지 않게 한다
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(GuestbookController);
  }
}
