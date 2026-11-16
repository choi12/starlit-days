// 회원의 방에 보일 것(유리병에 든 별 수, 방에 놓인 키울 물건)을 할 일과 끝낸 기록에서 센다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { RoomItemKind } from '@starlit-days/pixel-art';
import { Repository } from 'typeorm';
import { TodoCompletion } from '../todos/todo-completion.entity.js';
import { Todo } from '../todos/todo.entity.js';

// 방의 칸에 놓인 물건. days는 그 할 일을 끝낸 날 수다. 단계는 그림에 묶여 있어 앱이 정한다
export type RoomItem = {
  kind: RoomItemKind;
  slot: number;
  days: number;
};

// stars는 지금까지 끝낸 기록 수다. 병 하나에 드는 별 수는 그림에 묶여 있어 앱이 병으로 나눈다
export type Room = {
  stars: number;
  items: RoomItem[];
};

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(TodoCompletion)
    private readonly completions: Repository<TodoCompletion>,
    @InjectRepository(Todo) private readonly todos: Repository<Todo>,
  ) {}

  // 지운 할 일의 기록과 물건도 센다(모은 별과 물건이 할 일을 지워도 사라지지 않는다)
  async room(userId: number): Promise<Room> {
    const [stars, items] = await Promise.all([
      this.completions
        .createQueryBuilder('completion')
        .innerJoin('completion.todo', 'todo')
        .select('COUNT(*)', 'stars')
        .where('todo.userId = :userId', { userId })
        // MySQL 드라이버는 COUNT 결과(BIGINT)를 글자로 준다
        .getRawOne<{ stars: string }>(),
      this.todos
        .createQueryBuilder('todo')
        .leftJoin('todo.completions', 'completion')
        .select('todo.itemKind', 'kind')
        .addSelect('todo.itemSlot', 'slot')
        .addSelect('COUNT(completion.todoId)', 'days')
        .where('todo.userId = :userId', { userId })
        .andWhere('todo.itemSlot IS NOT NULL')
        .groupBy('todo.id')
        .orderBy('todo.id')
        .getRawMany<{ kind: RoomItemKind; slot: number; days: string }>(),
    ]);
    return {
      stars: Number(stars?.stars ?? 0),
      items: items.map(({ kind, slot, days }) => ({
        kind,
        slot,
        days: Number(days),
      })),
    };
  }
}
