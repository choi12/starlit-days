// 로그인한 회원이 내 방 방명록을 보고, 내가 쓴 글이나 내 방에 온 글을 지우는 엔드포인트. 공개 api 주소의 /me/guestbook, /guestbook-entries로 들어온다
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { parseId } from '../common/page.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { type GuestbookPage, GuestbookService } from './guestbook.service.js';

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

  @Get('me/guestbook')
  mine(
    @CurrentUserId() userId: number,
    @Query() query: unknown,
  ): Promise<GuestbookPage> {
    return this.guestbook.mine(userId, parseBefore(query));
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
