// 앱 회원의 내 방(유리병의 별, 키울 물건, 방 꾸미기)과 모은 물건 배치, 방 꾸미기 아이템 사기와 저장
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { FriendsModule } from '../friends/friends.module.js';
import { GuestbookModule } from '../guestbook/guestbook.module.js';
import { NewsModule } from '../news/news.module.js';
import { Todo } from '../todos/todo.entity.js';
import { UsersModule } from '../users/users.module.js';
import { ItemsController } from './items.controller.js';
import { RoomStyleController } from './room-style.controller.js';
import { RoomController } from './room.controller.js';
import { RoomsService } from './rooms.service.js';
import { UserRoomStyle } from './user-room-style.entity.js';
import { UserRoomUnlock } from './user-room-unlock.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Todo, UserRoomStyle, UserRoomUnlock]),
    UsersModule,
    NewsModule,
    GuestbookModule,
    FriendsModule,
  ],
  controllers: [RoomController, ItemsController, RoomStyleController],
  providers: [RoomsService],
  // 이웃 방 구경이 이웃의 방을 같은 방식으로 센다
  exports: [RoomsService],
})
export class RoomsModule implements NestModule {
  // 회원마다 다른 응답이라 저장하지 않게 한다
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(RoomController, ItemsController);
  }
}
