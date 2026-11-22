// 로그인한 회원의 내 방 엔드포인트. 공개 api 주소의 /me/room으로 들어온다
import { Controller, Get, UseGuards } from '@nestjs/common';
import { FriendsService } from '../friends/friends.service.js';
import { GuestbookService } from '../guestbook/guestbook.service.js';
import { NewsService } from '../news/news.service.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { type Room, type RoomUnlock, RoomsService } from './rooms.service.js';

// 내 방에는 남은 별(balance, 하루 10개까지 센 모은 별 − 아이템을 사는 데 쓴 별. 체크를 취소해 모자라도 0)과 산 아이템(unlocks),
// 본 적 없는 소식(방문·응원)이 있는지(news)와 본 적 없는 방명록 글이 있는지(guestbook), 본 적 없는 친구 소식이 있는지(friends,
// 「이웃」 탭 아이콘의 점)도 담는다. 이웃 방 응답에는 넣지 않는다. 유리병(stars)은 모은 별 그대로라 사도 줄지 않는다
export type MyRoom = Room & {
  balance: number;
  unlocks: RoomUnlock[];
  news: boolean;
  guestbook: boolean;
  friends: boolean;
};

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
    const [room, earned, { unlocks, spent }, news, guestbook, friends] =
      await Promise.all([
        this.rooms.room(userId),
        this.rooms.balanceStars(userId),
        this.rooms.unlocks(userId),
        this.news.hasUnseen(userId),
        this.guestbook.hasUnseen(userId),
        this.friends.hasUnseen(userId),
      ]);
    return {
      ...room,
      balance: Math.max(0, earned - spent),
      unlocks,
      news,
      guestbook,
      friends,
    };
  }
}
