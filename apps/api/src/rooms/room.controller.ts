// 로그인한 회원의 내 방 엔드포인트. 공개 api 주소의 /me/room으로 들어온다
import { Controller, Get, UseGuards } from '@nestjs/common';
import type { MyRoom } from '@starlit-days/shared';
import { FriendsService } from '../friends/friends.service.js';
import { GuestbookService } from '../guestbook/guestbook.service.js';
import { NewsService } from '../news/news.service.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { RoomsService } from './rooms.service.js';

@Controller('me/room')
@UseGuards(UserSessionGuard)
export class RoomController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly news: NewsService,
    private readonly guestbook: GuestbookService,
    private readonly friends: FriendsService,
  ) {}

  @Get()
  async room(@CurrentUserId() userId: number): Promise<MyRoom> {
    const [room, { unlocks, spent }, news, guestbook, friends] =
      await Promise.all([
        this.rooms.room(userId),
        this.rooms.unlocks(userId),
        this.news.hasUnseen(userId),
        this.guestbook.hasUnseen(userId),
        this.friends.hasUnseen(userId),
      ]);
    return {
      ...room,
      balance: room.stars - spent,
      unlocks,
      news,
      guestbook,
      friends,
    };
  }
}
