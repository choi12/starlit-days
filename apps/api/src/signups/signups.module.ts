// 사전 신청 받기를 묶는 모듈
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Signup } from './signup.entity.js';
import { SignupsController } from './signups.controller.js';
import { SignupsService } from './signups.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Signup])],
  controllers: [SignupsController],
  providers: [SignupsService],
})
export class SignupsModule {}
