// 로그인한 회원이 친구 목록·받은·보낸 신청을 보고, 본 시각을 남기고, 신청을 받아 주거나 거절·취소하고, 친구를 끊는 엔드포인트.
// 공개 api 주소의 /me/friends·/me/friend-requests로 들어온다. 신청은 방 화면 자리(/me/neighbors/:slot, /rooms/:key)로 보낸다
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
  UseGuards,
} from '@nestjs/common';
import type { Friends } from '@starlit-days/shared';
import { z } from 'zod';
import { parseId } from '../common/page.js';
import { parseBody } from '../common/parse-body.js';
import { ROOM_KEY_PATTERN } from '../users/user.entity.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { FriendsService } from './friends.service.js';

// 친구 목록 응답의 latest(ISO 8601, UTC) 그대로다
const seenBody = z.object({ latest: z.iso.datetime() });

function requestId(value: string): number {
  const id = parseId(value);
  if (id === null) throw new NotFoundException({ error: 'not-found' });
  return id;
}

@Controller('me')
@UseGuards(UserSessionGuard)
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  // 보기만 하고 본 시각은 남기지 않는다. 앱이 받은 목록의 latest로 따로 남긴다
  @Get('friends')
  list(@CurrentUserId() userId: number): Promise<Friends> {
    return this.friends.list(userId);
  }

  // 목록을 받은 뒤 온 소식이 본 것으로 묻히지 않게, 지금이 아니라 앱이 본 목록의 가장 늦은 소식 시각을 남긴다
  @Put('friends/seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  async seen(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { latest } = parseBody(seenBody, body);
    await this.friends.markSeen(userId, new Date(latest));
  }

  // 친구 목록이 준 방 열쇠로 가리킨다. 확인 창은 앱이 띄운다
  @Delete('friends/:roomKey')
  @HttpCode(HttpStatus.NO_CONTENT)
  unfriend(
    @CurrentUserId() userId: number,
    @Param('roomKey') roomKey: string,
  ): Promise<void> {
    if (!ROOM_KEY_PATTERN.test(roomKey))
      throw new NotFoundException({ error: 'not-found' });
    return this.friends.unfriend(userId, roomKey);
  }

  @Post('friend-requests/:id/accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  accept(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.friends.accept(userId, requestId(id));
  }

  @Post('friend-requests/:id/reject')
  @HttpCode(HttpStatus.NO_CONTENT)
  reject(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.friends.reject(userId, requestId(id));
  }

  // 내가 보낸 신청을 취소한다
  @Delete('friend-requests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.friends.cancel(userId, requestId(id));
  }
}
