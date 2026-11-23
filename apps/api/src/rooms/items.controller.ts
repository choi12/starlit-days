// 로그인한 회원의 모은 물건 엔드포인트. 공개 api 주소의 /me/items로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import type { CollectedItemList } from '@starlit-days/shared';
import { z } from 'zod';
import { parseId } from '../common/page.js';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { RoomsService } from './rooms.service.js';

// 놓을 칸 번호(그 종류 칸의 0부터). null이면 방에서 뺀다. 종류마다 칸 수는 서비스가 본다
const placeBody = z.strictObject({ slot: z.int().min(0).nullable() });

function idOf(value: string): number {
  const id = parseId(value);
  if (id === null) throw new BadRequestException({ error: 'invalid-id' });
  return id;
}

@Controller('me/items')
@UseGuards(UserSessionGuard)
export class ItemsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  async items(@CurrentUserId() userId: number): Promise<CollectedItemList> {
    return { items: await this.rooms.items(userId) };
  }

  // id는 물건을 고른 할 일의 번호다
  @Put(':id/slot')
  @HttpCode(HttpStatus.NO_CONTENT)
  place(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<void> {
    return this.rooms.place(userId, idOf(id), parseBody(placeBody, body).slot);
  }

  // 지운 습관의 물건을 버린다
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  discard(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.rooms.discard(userId, idOf(id));
  }
}
