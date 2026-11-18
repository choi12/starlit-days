// 앱 회원끼리의 차단(차단하기, 차단 목록, 풀기)
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { UsersModule } from '../users/users.module.js';
import { BlocksController } from './blocks.controller.js';
import { BlocksService } from './blocks.service.js';
import { UserBlock } from './user-block.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserBlock]), UsersModule],
  controllers: [BlocksController],
  providers: [BlocksService],
})
export class BlocksModule implements NestModule {
  // 회원마다 다른 응답이라 저장하지 않게 한다
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(BlocksController);
  }
}
