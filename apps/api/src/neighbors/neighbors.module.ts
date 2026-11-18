// 앱 회원의 「이웃」 탭 건물(이웃 목록, 창문 불빛, 새로고침)과 이웃 방 구경·응원·방명록·친구 신청(건물 칸이나 방 열쇠로 연다)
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
import { RoomsModule } from '../rooms/rooms.module.js';
import { UsersModule } from '../users/users.module.js';
import { KeyRoomsController } from './key-rooms.controller.js';
import { NeighborRoomsController } from './neighbor-rooms.controller.js';
import { NeighborRoomsService } from './neighbor-rooms.service.js';
import { NeighborsController } from './neighbors.controller.js';
import { NeighborsService } from './neighbors.service.js';
import { RoomVisit } from './room-visit.entity.js';
import { UserNeighbor } from './user-neighbor.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserNeighbor, RoomVisit]),
    UsersModule,
    RoomsModule,
    NewsModule,
    GuestbookModule,
    FriendsModule,
  ],
  controllers: [
    NeighborsController,
    NeighborRoomsController,
    KeyRoomsController,
  ],
  providers: [NeighborsService, NeighborRoomsService],
})
export class NeighborsModule implements NestModule {
  // 회원마다 다른 응답이라 저장하지 않게 한다
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(
        NeighborsController,
        NeighborRoomsController,
        KeyRoomsController,
      );
  }
}
