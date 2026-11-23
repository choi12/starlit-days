// 로그인한 회원이 다른 회원을 차단하고, 차단 목록을 보고, 차단을 푸는 엔드포인트. 공개 api 주소의 /me/blocks로 들어온다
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
  UseGuards,
} from '@nestjs/common';
import type { BlockList } from '@starlit-days/shared';
import { z } from 'zod';
import { parseId } from '../common/page.js';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { BlocksService } from './blocks.service.js';
import { type MemberTarget, targetFields } from './member-target.js';

// 넷 가운데 하나만 보낸다
const blockBody: z.ZodType<MemberTarget> = z.union([
  z.strictObject(targetFields.slot),
  z.strictObject(targetFields.roomKey),
  z.strictObject(targetFields.guestbookEntryId),
  z.strictObject(targetFields.cheerId),
]);

@Controller('me/blocks')
@UseGuards(UserSessionGuard)
export class BlocksController {
  constructor(private readonly blocks: BlocksService) {}

  // 확인 창은 앱이 띄운다. 이미 차단한 회원이어도 결과가 같다
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  block(@CurrentUserId() userId: number, @Body() body: unknown): Promise<void> {
    return this.blocks.block(userId, parseBody(blockBody, body));
  }

  @Get()
  async list(@CurrentUserId() userId: number): Promise<BlockList> {
    return { blocks: await this.blocks.list(userId) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  unblock(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    const blockId = parseId(id);
    if (blockId === null) throw new NotFoundException({ error: 'not-found' });
    return this.blocks.unblock(userId, blockId);
  }
}
