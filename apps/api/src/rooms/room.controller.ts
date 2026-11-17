// 로그인한 회원의 내 방 엔드포인트. 공개 api 주소의 /me/room으로 들어온다
import { Controller, Get, UseGuards } from '@nestjs/common';
import { GuestbookService } from '../guestbook/guestbook.service.js';
import { NewsService } from '../news/news.service.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { type Room, RoomsService } from './rooms.service.js';

// 내 방에는 본 적 없는 소식(방문·응원)이 있는지(news)와 본 적 없는 방명록 글이 있는지(guestbook)도 담는다. 이웃 방 응답에는 넣지 않는다
export type MyRoom = Room & { news: boolean; guestbook: boolean };

@Controller('me/room')
@UseGuards(UserSessionGuard)
export class RoomController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly news: NewsService,
    private readonly guestbook: GuestbookService,
  ) {}

  @Get()
  async room(@CurrentUserId() userId: number): Promise<MyRoom> {
    const [room, news, guestbook] = await Promise.all([
      this.rooms.room(userId),
      this.news.hasUnseen(userId),
      this.guestbook.hasUnseen(userId),
    ]);
    return { ...room, news, guestbook };
  }
}
