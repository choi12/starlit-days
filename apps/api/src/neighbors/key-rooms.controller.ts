// 로그인한 회원이 방명록 글·소식의 응원한 이웃에서 받은 방 열쇠로 그 이웃의 방을 구경하고 응원하고 방명록을 보고 쓰고 친구 신청을 보내는 엔드포인트.
// 공개 api 주소의 /rooms/:key로 들어오고, 건물 칸으로 여는 방(/me/neighbors/:slot)과 같은 일을 한다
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
import { guestbookPost } from '../guestbook/guestbook-body.js';
import { parseBefore } from '../guestbook/guestbook.controller.js';
import type { GuestbookEntryView } from '../guestbook/guestbook.service.js';
import { ROOM_KEY_PATTERN } from '../users/user.entity.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import {
  type NeighborGuestbookPage,
  type NeighborRoom,
  NeighborRoomsService,
  type RoomRef,
} from './neighbor-rooms.service.js';

// 형식이 틀린 열쇠는 맞는 회원이 없는 열쇠와 같이 404다
function keyOf(value: string): RoomRef {
  if (!ROOM_KEY_PATTERN.test(value))
    throw new NotFoundException({ error: 'not-found' });
  return { roomKey: value };
}

@Controller('rooms/:key')
@UseGuards(UserSessionGuard)
export class KeyRoomsController {
  constructor(private readonly rooms: NeighborRoomsService) {}

  // 방을 보여 주면서 방 주인에게 보일 방문을 남기므로 GET이 아니다. 같은 날 다시 보내도 방문은 하나다
  @Post('visits')
  @HttpCode(HttpStatus.OK)
  visit(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
  ): Promise<NeighborRoom> {
    return this.rooms.visit(userId, keyOf(key));
  }

  // 오늘 이 이웃을 응원한다. 같은 날 다시 보내도 결과가 같다
  @Put('cheer')
  @HttpCode(HttpStatus.NO_CONTENT)
  cheer(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
  ): Promise<void> {
    return this.rooms.cheer(userId, keyOf(key));
  }

  // 방 화면의 친구 버튼. 상대도 나에게 신청했으면 바로 친구가 된다(방 화면의 「받아 주기」도 이 요청이다). 다시 보내도 결과가 같다.
  // 내 친구가 한도면 409 friend-limit, 바로 친구가 되는데 상대가 한도면 409 their-friend-limit, 24시간 한도를 넘으면 429 daily-limit다
  @Put('friend-request')
  requestFriend(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
  ): Promise<{ status: 'sent' | 'friends' }> {
    return this.rooms.requestFriend(userId, keyOf(key));
  }

  // 방 화면의 「신청 취소」. 보낸 신청이 없으면 404다
  @Delete('friend-request')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelFriendRequest(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
  ): Promise<void> {
    return this.rooms.cancelFriendRequest(userId, keyOf(key));
  }

  @Get('guestbook')
  guestbook(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
    @Query() query: unknown,
  ): Promise<NeighborGuestbookPage> {
    return this.rooms.guestbook(userId, keyOf(key), parseBefore(query));
  }

  // 쓴 글을 돌려준다. 욕설이 있으면 400 banned-word, 친구가 아닌 방에 비밀글을 쓰면 409 not-friends다
  @Post('guestbook')
  writeGuestbook(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
    @Body() body: unknown,
  ): Promise<GuestbookEntryView> {
    const target = keyOf(key);
    return this.rooms.writeGuestbook(userId, target, guestbookPost(body));
  }
}
