// 핸들(@아이디)로 친구가 될 사람을 찾는 엔드포인트. 공개 api 주소의 /handles로 들어온다.
// 정확히 같은 핸들 한 명만 주고 횟수는 막지 않는다(찾은 방은 「이웃 바꾸기」와 방명록으로도 볼 수 있고 신청은 24시간 한도에 걸린다)
import {
  Controller,
  Get,
  NotFoundException,
  Param,
  UseGuards,
} from '@nestjs/common';
import { type HandleMatch, normalizeHandle } from '@starlit-days/shared';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { FriendsService } from './friends.service.js';

@Controller('handles')
@UseGuards(UserSessionGuard)
export class HandlesController {
  constructor(private readonly friends: FriendsService) {}

  // 앞의 @와 대소문자는 무시한다. 규칙에 맞지 않는 핸들은 있을 수 없어 찾지 못한 것과 같은 404다
  @Get(':handle')
  find(
    @CurrentUserId() userId: number,
    @Param('handle') value: string,
  ): Promise<HandleMatch> {
    const handle = normalizeHandle(value);
    if (handle === null) throw new NotFoundException({ error: 'not-found' });
    return this.friends.findByHandle(userId, handle);
  }
}
