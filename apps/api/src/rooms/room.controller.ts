// 로그인한 회원의 내 방 엔드포인트. 공개 api 주소의 /me/room으로 들어온다
import { Controller, Get, UseGuards } from '@nestjs/common';
import { NewsService } from '../news/news.service.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { type Room, RoomsService } from './rooms.service.js';

// 내 방에는 본 적 없는 소식이 있는지(news)도 담는다. 이웃 방 응답에는 넣지 않는다
export type MyRoom = Room & { news: boolean };

@Controller('me/room')
@UseGuards(UserSessionGuard)
export class RoomController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly news: NewsService,
  ) {}

  @Get()
  async room(@CurrentUserId() userId: number): Promise<MyRoom> {
    const [room, news] = await Promise.all([
      this.rooms.room(userId),
      this.news.hasUnseen(userId),
    ]);
    return { ...room, news };
  }
}
