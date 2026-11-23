// 로그인한 회원이 내 방 방명록을 보고 본 시각을 남기고, 내가 쓴 글이나 내 방에 온 글을 지우는 엔드포인트. 공개 api 주소의 /me/guestbook, /guestbook-entries로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { GuestbookPage } from '@starlit-days/shared';
import { z } from 'zod';
import { parseId } from '../common/page.js';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { GuestbookService } from './guestbook.service.js';

// 받은 글의 createdAt(ISO 8601, UTC) 그대로다
const seenBody = z.object({ latest: z.iso.datetime() });

// ?before=<글 번호>. 그 번호보다 앞에 쓴 글을 준다. 없으면 가장 늦은 글부터다
export function parseBefore(query: unknown): number | undefined {
  const { before } = (query ?? {}) as Record<string, unknown>;
  if (before === undefined) return undefined;
  const id = typeof before === 'string' ? parseId(before) : null;
  if (id === null) throw new BadRequestException({ error: 'invalid-before' });
  return id;
}

@Controller()
@UseGuards(UserSessionGuard)
export class GuestbookController {
  constructor(private readonly guestbook: GuestbookService) {}

  // 보기만 하고 본 시각은 남기지 않는다. 앱이 받은 글의 쓴 시각으로 따로 남긴다
  @Get('me/guestbook')
  mine(
    @CurrentUserId() userId: number,
    @Query() query: unknown,
  ): Promise<GuestbookPage> {
    return this.guestbook.mine(userId, parseBefore(query));
  }

  // 목록을 받은 뒤 들어온 글이 본 것으로 묻히지 않게, 지금이 아니라 앱이 본 첫 쪽 글의 가장 늦은 쓴 시각을 남긴다
  @Put('me/guestbook/seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  async seen(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { latest } = parseBody(seenBody, body);
    await this.guestbook.markSeen(userId, new Date(latest));
  }

  // 확인 창은 앱이 띄운다
  @Delete('guestbook-entries/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    const entryId = parseId(id);
    if (entryId === null) throw new NotFoundException({ error: 'not-found' });
    return this.guestbook.remove(userId, entryId);
  }
}
