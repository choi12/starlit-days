// 로그인한 회원의 방 꾸미기 저장과 아이템 사기 엔드포인트. 공개 api 주소의 /me/room-style로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  parseRoomStyle,
  type RoomStylePart,
  roomStylePrice,
} from '@starlit-days/pixel-art';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { RoomsService } from './rooms.service.js';

// 살 아이템. part는 꾸미기 부분(wall·pattern·floor·rug·curtain), name은 그 부분 표의 아이템 이름이다
const unlockBody = z.strictObject({ part: z.string(), name: z.string() });

@Controller('me/room-style')
@UseGuards(UserSessionGuard)
export class RoomStyleController {
  constructor(private readonly rooms: RoomsService) {}

  // 꾸미기 화면에서 고른 방. 처음 꾸밀 때와 바꿀 때 같은 요청이다. 사지 않은 아이템이 있으면 409 locked다
  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  async save(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const style = parseRoomStyle(body);
    if (!style) throw new BadRequestException({ error: 'invalid-body' });
    await this.rooms.saveStyle(userId, style);
  }

  // 꾸미기 화면에서 아이템 하나를 모은 별로 산다. 이미 샀으면 그대로 204다. 모르는 부분·아이템과
  // 처음부터 가진(값이 0인) 아이템은 400 invalid-body, 남은 별이 값보다 적으면 409 not-enough-stars다
  @Post('unlocks')
  @HttpCode(HttpStatus.NO_CONTENT)
  async unlock(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { part, name } = parseBody(unlockBody, body);
    const price = roomStylePrice(part, name);
    if (!price) throw new BadRequestException({ error: 'invalid-body' });
    // 값이 있으면 아는 부분이다
    await this.rooms.unlock(userId, part as RoomStylePart, name, price);
  }
}
