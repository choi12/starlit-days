// 로그인한 회원이 「이웃」 탭 건물의 칸 번호로 이웃 방을 구경하고 응원하고 방명록을 보고 쓰는 엔드포인트. 공개 api 주소의 /me/neighbors/:slot으로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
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
import { parseBody } from '../common/parse-body.js';
import { guestbookBody } from '../guestbook/guestbook-body.js';
import { parseBefore } from '../guestbook/guestbook.controller.js';
import type {
  GuestbookEntryView,
  GuestbookPage,
} from '../guestbook/guestbook.service.js';
import { hasProfanity } from '../moderation/banned-words.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import {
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
    return this.rooms.visit(userId, slotOf(slot));
  }

  // 오늘 이 이웃을 응원한다. 같은 날 다시 보내도 결과가 같다
  @Put('cheer')
  @HttpCode(HttpStatus.NO_CONTENT)
  cheer(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
  ): Promise<void> {
    return this.rooms.cheer(userId, slotOf(slot));
  }

  @Get('guestbook')
  guestbook(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
    @Query() query: unknown,
  ): Promise<GuestbookPage> {
    return this.rooms.guestbook(userId, slotOf(slot), parseBefore(query));
  }

  // 쓴 글을 돌려준다. 욕설이 있으면 400 banned-word다
  @Post('guestbook')
  writeGuestbook(
    @CurrentUserId() userId: number,
    @Param('slot') slot: string,
    @Body() body: unknown,
  ): Promise<GuestbookEntryView> {
    const target = slotOf(slot);
    const { body: text } = parseBody(guestbookBody, body);
    if (hasProfanity(text))
      throw new BadRequestException({ error: 'banned-word' });
    return this.rooms.writeGuestbook(userId, target, text);
  }
}
