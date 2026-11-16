// 앱 회원의 할 일과 끝낸 기록
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../common/no-store.js';
import { User } from '../users/user.entity.js';
import { UsersModule } from '../users/users.module.js';
import { TodoCompletion } from './todo-completion.entity.js';
import { Todo } from './todo.entity.js';
import { TodosController } from './todos.controller.js';
import { TodosService } from './todos.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Todo, TodoCompletion, User]),
    UsersModule,
  ],
  controllers: [TodosController],
  providers: [TodosService],
})
export class TodosModule implements NestModule {
  // 회원이 쓴 할 일 제목을 담은 응답
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(TodosController);
  }
}
