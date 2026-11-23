// 웹 체험판의 체험 마을(시연 이웃과 미리 채운 기록)을 만드는 모듈
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { UsersModule } from '../users/users.module.js';
import { DemoVillage } from './demo-village.entity.js';
import { DemoController } from './demo.controller.js';
import { DemoService } from './demo.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([DemoVillage]), UsersModule],
  controllers: [DemoController],
  providers: [DemoService],
  exports: [DemoService],
})
export class DemoModule implements NestModule {
  // 세션 토큰을 담은 응답
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes('demo/{*path}');
  }
}
