// 앱 회원끼리 서로 수락하는 친구(신청·받아 주기·거절·취소, 친구 목록과 창문 불빛, 끊기, 새 친구 소식, 핸들로 찾기)
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { UsersModule } from '../users/users.module.js';
import { FriendRequest } from './friend-request.entity.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';
import { Friendship } from './friendship.entity.js';
import { HandlesController } from './handles.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([FriendRequest, Friendship]), UsersModule],
  controllers: [FriendsController, HandlesController],
  providers: [FriendsService],
  // 이웃 방 화면이 신청을 보내고 친구 사이를 싣고, 내 방·건물 응답이 새 친구 소식을 싣는다
  exports: [FriendsService],
})
export class FriendsModule implements NestModule {
  // 회원마다 다른 응답이라 저장하지 않게 한다
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(FriendsController, HandlesController);
  }
}
