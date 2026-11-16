// 로그인한 회원의 내 방 엔드포인트. 공개 api 주소의 /me/room으로 들어온다
import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import { type Room, RoomsService } from './rooms.service.js';

@Controller('me/room')
@UseGuards(UserSessionGuard)
export class RoomController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  room(@CurrentUserId() userId: number): Promise<Room> {
    return this.rooms.room(userId);
  }
}
