// 로그인한 회원이 「이웃」 탭 건물의 칸 번호로 이웃 방을 구경하고 응원하고 방명록을 보고 쓰고 친구 신청을 보내는 엔드포인트. 공개 api 주소의 /me/neighbors/:slot으로 들어온다
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BUILDING_NEIGHBORS } from '@starlit-days/pixel-art';
import { guestbookPost } from '../guestbook/guestbook-body.js';
import { parseBefore } from '../guestbook/guestbook.controller.js';
import type { GuestbookEntryView } from '../guestbook/guestbook.service.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import {
  type NeighborGuestbookPage,
  type NeighborRoom,
  NeighborRoomsService,
} from './neighbor-rooms.service.js';

// 칸 번호는 0부터 BUILDING_NEIGHBORS - 1까지다. 아니면 그런 이웃 방이 없다
function slotOf(value: string): number {
  const slot = /^(0|[1-9]\d?)$/.test(value) ? Number(value) : -1;
  if (slot < 0 || slot >= BUILDING_NEIGHBORS)
    throw new NotFoundException({ error: 'not-found' });
  return slot;
}

@Controller('me/neighbors/:slot')
@UseGuards(UserSessionGuard)
export class NeighborRoomsController {
  constructor(private readonly rooms: NeighborRoomsService) {}

  // 방을 보여 주면서 방 주인에게 보일 방문을 남기므로 GET이 아니다. 같은 날 다시 보내도 방문은 하나다
  @Post('visits')
  @HttpCode(HttpStatus.OK)
  visit(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
  ): Promise<NeighborRoom> {
    return this.rooms.visit(userId, { slot: slotOf(slot) });
  }

  // 오늘 이 이웃을 응원한다. 같은 날 다시 보내도 결과가 같다
  @Put('cheer')
  @HttpCode(HttpStatus.NO_CONTENT)
  cheer(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
  ): Promise<void> {
    return this.rooms.cheer(userId, { slot: slotOf(slot) });
  }

  // 방 화면의 친구 버튼. 상대도 나에게 신청했으면 바로 친구가 된다(방 화면의 「받아 주기」도 이 요청이다). 다시 보내도 결과가 같다.
  // 내 친구가 한도면 409 friend-limit, 바로 친구가 되는데 상대가 한도면 409 their-friend-limit, 24시간 한도를 넘으면 429 daily-limit다
  @Put('friend-request')
  requestFriend(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
  ): Promise<{ status: 'sent' | 'friends' }> {
    return this.rooms.requestFriend(userId, { slot: slotOf(slot) });
  }

  // 방 화면의 「신청 취소」. 보낸 신청이 없으면 404다
  @Delete('friend-request')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelFriendRequest(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
  ): Promise<void> {
    return this.rooms.cancelFriendRequest(userId, { slot: slotOf(slot) });
  }

  @Get('guestbook')
  guestbook(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
    @Query() query: unknown,
  ): Promise<NeighborGuestbookPage> {
    return this.rooms.guestbook(
      userId,
      { slot: slotOf(slot) },
      parseBefore(query),
    );
  }

  // 쓴 글을 돌려준다. 욕설이 있으면 400 banned-word, 친구가 아닌 방에 비밀글을 쓰면 409 not-friends다
  @Post('guestbook')
  writeGuestbook(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
    @Body() body: unknown,
  ): Promise<GuestbookEntryView> {
    const target = { slot: slotOf(slot) };
    return this.rooms.writeGuestbook(userId, target, guestbookPost(body));
  }
}
