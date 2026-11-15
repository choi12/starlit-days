// 로그인한 회원의 내 정보, 나·펫 모습과 하루 시각 저장, 계정 삭제 엔드포인트. 공개 api 주소의 /me로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Put,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { parseAvatar } from '@starlit-days/pixel-art';
import { parseBody } from '../common/parse-body.js';
import { daySettingsBody } from './day-settings.js';
import { CurrentUserId, UserSessionGuard } from './user-session.guard.js';
import { type Me, UsersService } from './users.service.js';

@Controller('me')
@UseGuards(UserSessionGuard)
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async me(@CurrentUserId() userId: number): Promise<Me> {
    const me = await this.users.findMe(userId);
    if (!me) throw new UnauthorizedException({ error: 'unauthenticated' });
    return me;
  }

  // 꾸미기 화면에서 고른 모습. 처음 고를 때와 바꿀 때 같은 요청이다
  @Put('avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  async saveAvatar(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const avatar = parseAvatar(body);
    if (!avatar) throw new BadRequestException({ error: 'invalid-body' });
    await this.users.saveAvatar(userId, avatar);
  }

  // 하루가 바뀌는 시각과 그 시각을 세는 기기 시간대를 함께 바꾼다
  @Put('day-settings')
  @HttpCode(HttpStatus.NO_CONTENT)
  async saveDaySettings(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    await this.users.saveDaySettings(userId, parseBody(daySettingsBody, body));
  }

  // 확인 창은 앱이 띄운다. 지운 뒤에는 이 토큰도 쓸 수 없다
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUserId() userId: number): Promise<void> {
    await this.users.remove(userId);
  }
}
