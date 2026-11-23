// 로그인한 회원의 할 일 엔드포인트. 공개 api 주소의 /todos로 들어온다
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { TodoDay, TodoView } from '@starlit-days/shared';
import { parseId } from '../common/page.js';
import { parseBody } from '../common/parse-body.js';
import {
  CurrentUserId,
  UserSessionGuard,
} from '../users/user-session.guard.js';
import {
  createTodoBody,
  isoDate,
  todoDateQuery,
  updateTodoBody,
} from './todo-bodies.js';
import { TodosService } from './todos.service.js';

function idOf(value: string): number {
  const id = parseId(value);
  if (id === null) throw new BadRequestException({ error: 'invalid-id' });
  return id;
}

function dateOf(value: string): string {
  const parsed = isoDate.safeParse(value);
  if (!parsed.success) throw new BadRequestException({ error: 'invalid-date' });
  return parsed.data;
}

@Controller('todos')
@UseGuards(UserSessionGuard)
export class TodosController {
  constructor(private readonly todos: TodosService) {}

  // ?date=YYYY-MM-DD 날의 목록. 없으면 오늘이다
  @Get()
  day(
    @CurrentUserId() userId: number,
    @Query() query: unknown,
  ): Promise<TodoDay> {
    const parsed = todoDateQuery.safeParse(query);
    if (!parsed.success)
      throw new BadRequestException({ error: 'invalid-date' });
    return this.todos.day(userId, parsed.data.date);
  }

  @Post()
  create(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<TodoView> {
    return this.todos.create(userId, parseBody(createTodoBody, body));
  }

  // 지난 할 일을 모두 오늘로 옮긴다
  @Post('overdue/move-to-today')
  @HttpCode(HttpStatus.NO_CONTENT)
  moveOverdueToToday(@CurrentUserId() userId: number): Promise<void> {
    return this.todos.moveOverdueToToday(userId);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<void> {
    return this.todos.update(userId, idOf(id), parseBody(updateTodoBody, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.todos.remove(userId, idOf(id));
  }

  // 그날 끝냈다고 체크한다
  @Put(':id/completions/:date')
  @HttpCode(HttpStatus.NO_CONTENT)
  complete(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
    @Param('date') date: string,
  ): Promise<void> {
    return this.todos.complete(userId, idOf(id), dateOf(date));
  }

  // 그날 체크를 취소한다
  @Delete(':id/completions/:date')
  @HttpCode(HttpStatus.NO_CONTENT)
  uncomplete(
    @CurrentUserId() userId: number,
    @Param('id') id: string,
    @Param('date') date: string,
  ): Promise<void> {
    return this.todos.uncomplete(userId, idOf(id), dateOf(date));
  }
}
