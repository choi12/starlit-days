// 로그인한 회원의 「이웃」 탭 건물 엔드포인트. 공개 api 주소의 /me/neighbors로 들어온다
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { type Building, NeighborsService } from './neighbors.service.js';

@Controller('me/neighbors')
@UseGuards(UserSessionGuard)
export class NeighborsController {
  constructor(private readonly neighbors: NeighborsService) {}

  // 볼 때 이웃이 없으면 고르고, 탈퇴·쉬는 이웃 칸만 바꾼다(앱이 요청하는 일이 아니라 서버가 맞춰 두는 일이다)
  @Get()
  building(@CurrentUserId() userId: number): Promise<Building> {
    return this.neighbors.building(userId);
  }

  // 「이웃」 탭의 새로고침 버튼. 다시 고른 건물을 돌려준다
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@CurrentUserId() userId: number): Promise<Building> {
    return this.neighbors.refresh(userId);
  }
}
