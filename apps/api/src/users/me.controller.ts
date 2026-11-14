// 로그인한 회원의 내 정보와 계정 삭제 엔드포인트. 공개 api 주소의 /me로 들어온다
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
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

  // 확인 창은 앱이 띄운다. 지운 뒤에는 이 토큰도 쓸 수 없다
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUserId() userId: number): Promise<void> {
    await this.users.remove(userId);
  }
}
