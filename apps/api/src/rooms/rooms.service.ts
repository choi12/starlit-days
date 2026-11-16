// 회원의 방에 보일 것(유리병에 든 별 수, 방에 놓인 키울 물건)을 할 일과 끝낸 기록에서 세고, 모은 물건을 칸에 놓고 뺀다
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ROOM_ITEM_SLOTS, type RoomItemKind } from '@starlit-days/pixel-art';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { lockItems } from '../todos/item-slots.js';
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

// 회원이 모은 키울 물건 하나(물건을 고른 반복 할 일 하나). slot이 null이면 방에 놓이지 않았다.
// deleted는 그 할 일을 지웠는지다(물건은 남고 더 자라지 않는다)
export type CollectedItem = {
  id: number;
  title: string;
  kind: RoomItemKind;
  slot: number | null;
  days: number;
  deleted: boolean;
};

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(TodoCompletion)
    private readonly completions: Repository<TodoCompletion>,
    @InjectRepository(Todo) private readonly todos: Repository<Todo>,
    private readonly dataSource: DataSource,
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

  // 물건을 고른 할 일을 지운 것까지 모두 준다(한 번짜리는 물건이 없다)
  async items(userId: number): Promise<CollectedItem[]> {
    const rows = await this.todos
      .createQueryBuilder('todo')
      .leftJoin('todo.completions', 'completion')
      .select('todo.id', 'id')
      .addSelect('todo.title', 'title')
      .addSelect('todo.itemKind', 'kind')
      .addSelect('todo.itemSlot', 'slot')
      .addSelect('todo.deletedAt', 'deletedAt')
      .addSelect('COUNT(completion.todoId)', 'days')
      .where('todo.userId = :userId', { userId })
      .andWhere('todo.itemKind IS NOT NULL')
      .groupBy('todo.id')
      .orderBy('todo.id')
      .getRawMany<{
        id: number;
        title: string;
        kind: RoomItemKind;
        slot: number | null;
        deletedAt: Date | null;
        days: string;
      }>();
    return rows.map(({ deletedAt, days, ...item }) => ({
      ...item,
      days: Number(days),
      deleted: deletedAt !== null,
    }));
  }

  // 물건을 그 종류의 칸에 놓는다(slot이 null이면 뺀다). 그 칸에 다른 물건이 있으면 맞바꾼다:
  // 있던 물건은 옮기는 물건의 옛 칸으로 가고, 옛 칸이 없으면 모은 물건으로 돌아간다.
  // 지운 할 일의 물건도 옮길 수 있다. 할 일 만들기·고치기와 같은 차례(회원 → 할 일)로 잠근다
  async place(userId: number, id: number, slot: number | null): Promise<void> {
    await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      await lockItems(manager, userId);
      const todo = await manager.findOneBy(Todo, {
        id,
        userId,
        itemKind: Not(IsNull()),
      });
      if (!todo?.itemKind) throw new NotFoundException({ error: 'not-found' });
      if (slot !== null && slot >= ROOM_ITEM_SLOTS[todo.itemKind]) {
        throw new BadRequestException({ error: 'invalid-slot' });
      }
      if (slot === todo.itemSlot) return;
      if (slot !== null) {
        const occupant = await manager.findOneBy(Todo, {
          userId,
          itemKind: todo.itemKind,
          itemSlot: slot,
        });
        if (occupant) {
          // 옛 칸을 먼저 비워야 있던 물건을 그리로 옮길 때 (회원, 종류, 칸) 고유 색인에 걸리지 않는다
          await manager.update(Todo, { id }, { itemSlot: null });
          await manager.update(
            Todo,
            { id: occupant.id },
            { itemSlot: todo.itemSlot },
          );
        }
      }
      await manager.update(Todo, { id }, { itemSlot: slot });
    });
  }
}
