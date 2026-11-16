// 회원의 할 일을 날짜별로 보여 주고, 만들기·고치기·지우기·체크와 지난 할 일을 오늘로 옮기기를 맡는다
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ROOM_ITEM_SLOTS, type RoomItemKind } from '@starlit-days/pixel-art';
import {
  Brackets,
  DataSource,
  type EntityManager,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { isDuplicateEntry } from '../common/mysql-errors.js';
import { User } from '../users/user.entity.js';
import {
  fromWeekdayBits,
  isoWeekday,
  toWeekdayBits,
  todayFor,
} from './days.js';
import type { CreateTodo, UpdateTodo } from './todo-bodies.js';
import { TodoCompletion } from './todo-completion.entity.js';
import { Todo } from './todo.entity.js';

// date는 한 번짜리면 그날, 반복이면 시작한 날이다. weekdays가 null이면 한 번짜리다.
// item은 반복 할 일로 키우는 물건이다(한 번짜리와 물건을 고르기 전에 만든 반복 할 일은 null).
// done은 목록의 날짜에 끝냈는지다
export type TodoView = {
  id: number;
  title: string;
  date: string;
  weekdays: number[] | null;
  item: RoomItemKind | null;
  done: boolean;
};

// today는 서버가 회원의 시간대·하루 시각으로 센 오늘이고, date는 보여 주는 날이다.
// overdue는 오늘 전 날짜인데 끝내지 않은 한 번짜리 할 일(지난 할 일)이다
export type TodoDay = {
  today: string;
  date: string;
  todos: TodoView[];
  overdue: TodoView[];
};

@Injectable()
export class TodosService {
  constructor(
    @InjectRepository(Todo) private readonly todos: Repository<Todo>,
    @InjectRepository(TodoCompletion)
    private readonly completions: Repository<TodoCompletion>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  async day(userId: number, date: string | undefined): Promise<TodoDay> {
    const today = await this.today(userId);
    const day = date ?? today;
    const bit = toWeekdayBits([isoWeekday(day)]);
    // 지난 날에도 지금 요일 규칙으로 보이고, 요일을 고친 뒤에도 그날 끝낸 기록이 있으면 보인다
    const todos = await this.todos
      .createQueryBuilder('todo')
      .leftJoinAndSelect(
        'todo.completions',
        'completion',
        'completion.date = :day',
        { day },
      )
      .where('todo.userId = :userId', { userId })
      .andWhere('todo.deletedAt IS NULL')
      .andWhere(
        new Brackets((qb) =>
          qb
            .where('todo.weekdays IS NULL AND todo.date = :day')
            .orWhere(
              'todo.weekdays IS NOT NULL AND todo.date <= :day AND (todo.weekdays & :bit) <> 0',
              { bit },
            )
            .orWhere('completion.todoId IS NOT NULL'),
        ),
      )
      .orderBy('todo.id')
      .getMany();
    // 한 번짜리는 그 날짜에만 체크하므로 끝낸 기록이 하나라도 있으면 끝낸 것이다
    const overdue = await this.todos
      .createQueryBuilder('todo')
      .leftJoin('todo.completions', 'completion')
      .where('todo.userId = :userId', { userId })
      .andWhere('todo.deletedAt IS NULL')
      .andWhere('todo.weekdays IS NULL AND todo.date < :today', { today })
      .andWhere('completion.todoId IS NULL')
      .orderBy('todo.date')
      .addOrderBy('todo.id')
      .getMany();
    return {
      today,
      date: day,
      todos: todos.map((todo) => toView(todo, !!todo.completions?.length)),
      overdue: overdue.map((todo) => toView(todo, false)),
    };
  }

  // 한 번짜리 날짜는 오늘부터 고른다(지난 날이면 바로 지난 할 일이 된다).
  // 반복 할 일의 물건은 그 종류에 빈 칸이 있으면 바로 방에 놓인다
  async create(userId: number, body: CreateTodo): Promise<TodoView> {
    const today = await this.today(userId);
    const once = 'date' in body;
    if (once && body.date < today) {
      throw new BadRequestException({ error: 'past-date' });
    }
    const now = new Date();
    const values = {
      userId,
      title: body.title,
      date: once ? body.date : today,
      weekdays: once ? null : toWeekdayBits(body.weekdays),
      itemKind: once ? null : body.item,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    if (values.itemKind === null) {
      const { identifiers } = await this.todos.insert(values);
      return toView({ id: identifiers[0].id as number, ...values }, false);
    }
    const kind = values.itemKind;
    return this.dataSource.transaction('READ COMMITTED', async (manager) => {
      await lockItems(manager, userId);
      const itemSlot = await freeSlot(manager, userId, kind);
      const { identifiers } = await manager.insert(Todo, {
        ...values,
        itemSlot,
      });
      return toView({ id: identifiers[0].id as number, ...values }, false);
    });
  }

  // 끝낸 한 번짜리는 날짜를 바꾸지 않는다(끝낸 기록의 날짜가 할 일의 날짜다).
  // 물건을 고르기 전에 만든 반복 할 일은 물건을 골라야 저장된다. 종류를 바꾸면 놓였던 칸을 비우고
  // 새 종류의 빈 칸에 놓는다(자란 날 수는 끝낸 기록으로 세므로 그대로다).
  // 같은 할 일을 동시에 체크하면 체크가 할 일 행을 공유 잠금으로 읽으므로, 이쪽은 쓰기 잠금으로 읽어 차례를 정한다
  async update(userId: number, id: number, body: UpdateTodo): Promise<void> {
    await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      // 물건 칸을 정하는 다른 요청과 같은 차례(회원 → 할 일)로 잠근다
      if (body.item) await lockItems(manager, userId);
      const todo = await manager.findOne(Todo, {
        where: { id, userId, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!todo) throw new NotFoundException({ error: 'not-found' });
      const once = todo.weekdays === null;
      if (once ? body.weekdays || body.item : body.date) {
        throw new BadRequestException({ error: 'invalid-body' });
      }
      if (!once && todo.itemKind === null && !body.item) {
        throw new BadRequestException({ error: 'item-required' });
      }
      const changes: Partial<Todo> = {};
      if (body.title !== undefined) changes.title = body.title;
      if (body.weekdays) changes.weekdays = toWeekdayBits(body.weekdays);
      if (body.item && body.item !== todo.itemKind) {
        changes.itemKind = body.item;
        changes.itemSlot = await freeSlot(manager, userId, body.item);
      }
      if (body.date !== undefined && body.date !== todo.date) {
        if (body.date < (await this.today(userId))) {
          throw new BadRequestException({ error: 'past-date' });
        }
        if (await manager.existsBy(TodoCompletion, { todoId: id })) {
          throw new ConflictException({ error: 'completed' });
        }
        changes.date = body.date;
      }
      await manager.update(Todo, { id }, { ...changes, updatedAt: new Date() });
    });
  }

  // 회원에게서는 사라지고 끝낸 기록은 남는다. 이미 지운 할 일을 다시 지워도 성공이다
  async remove(userId: number, id: number): Promise<void> {
    const todo = await this.todos.findOneBy({ id, userId });
    if (!todo) throw new NotFoundException({ error: 'not-found' });
    if (todo.deletedAt === null) {
      await this.todos.update({ id }, { deletedAt: new Date() });
    }
  }

  // 지난 날은 언제든, 앞으로 올 날은 체크하지 않는다. 한 번짜리는 그 날짜에만,
  // 반복은 시작한 날부터 지금 고른 요일에만 체크한다. 이미 체크했으면 그대로 성공이다
  async complete(userId: number, id: number, date: string): Promise<void> {
    if (date > (await this.today(userId))) {
      throw new BadRequestException({ error: 'future-date' });
    }
    await this.dataSource.transaction(async (manager) => {
      const todo = await manager.findOne(Todo, {
        where: { id, userId, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_read' },
      });
      if (!todo) throw new NotFoundException({ error: 'not-found' });
      if (!isScheduled(todo, date)) {
        throw new BadRequestException({ error: 'not-scheduled' });
      }
      try {
        await manager.insert(TodoCompletion, {
          todoId: id,
          date,
          completedAt: new Date(),
        });
      } catch (error) {
        if (!isDuplicateEntry(error)) throw error;
      }
    });
  }

  // 체크를 취소하면 그날 기록을 지운다. 기록이 없어도 성공이다
  async uncomplete(userId: number, id: number, date: string): Promise<void> {
    if (!(await this.todos.existsBy({ id, userId, deletedAt: IsNull() }))) {
      throw new NotFoundException({ error: 'not-found' });
    }
    await this.completions.delete({ todoId: id, date });
  }

  // 지난 할 일 칸의 「모두 오늘로」. 그 사이 하루가 바뀌어 새로 지난 할 일이 된 것도 같이 옮긴다
  async moveOverdueToToday(userId: number): Promise<void> {
    const today = await this.today(userId);
    await this.todos
      .createQueryBuilder()
      .update()
      .set({ date: today, updatedAt: new Date() })
      .where('user_id = :userId', { userId })
      .andWhere('deleted_at IS NULL AND weekdays IS NULL AND date < :today', {
        today,
      })
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM todo_completions WHERE todo_completions.todo_id = todos.id)',
      )
      .execute();
  }

  // 회원의 오늘. 하루 시각을 아직 고르지 않은 회원은 할 일을 쓸 수 없다(앱은 그 화면을 먼저 연다)
  private async today(userId: number): Promise<string> {
    const user = await this.users.findOneBy({ id: userId });
    // 세션 검사 뒤 계정이 지워진 요청
    if (!user) throw new UnauthorizedException({ error: 'unauthenticated' });
    if (user.dayStartHour === null || user.timeZone === null) {
      throw new ConflictException({ error: 'day-settings-required' });
    }
    return todayFor(new Date(), user.timeZone, user.dayStartHour);
  }
}

// 한 회원의 물건 칸을 정하는 요청이 차례로 돌게 회원 행을 쓰기 잠금으로 읽는다.
// 트랜잭션은 READ COMMITTED라 잠금을 얻은 뒤의 읽기가 먼저 끝난 요청이 놓은 칸을 본다
async function lockItems(manager: EntityManager, userId: number) {
  const user = await manager.findOne(User, {
    where: { id: userId },
    lock: { mode: 'pessimistic_write' },
  });
  // 세션 검사 뒤 계정이 지워진 요청
  if (!user) throw new UnauthorizedException({ error: 'unauthenticated' });
}

// 그 종류의 칸 중 비어 있는 앞 칸. 지운 할 일의 물건도 칸을 차지한다. 모두 차면 null(방에 놓이지 않는다)
async function freeSlot(
  manager: EntityManager,
  userId: number,
  kind: RoomItemKind,
): Promise<number | null> {
  const placed = await manager.find(Todo, {
    select: { itemSlot: true },
    where: { userId, itemKind: kind, itemSlot: Not(IsNull()) },
  });
  const taken = new Set(placed.map(({ itemSlot }) => itemSlot));
  for (let slot = 0; slot < ROOM_ITEM_SLOTS[kind]; slot++) {
    if (!taken.has(slot)) return slot;
  }
  return null;
}

function isScheduled(todo: Todo, date: string): boolean {
  if (todo.weekdays === null) return date === todo.date;
  return (
    date >= todo.date &&
    (todo.weekdays & toWeekdayBits([isoWeekday(date)])) !== 0
  );
}

function toView(
  todo: Pick<Todo, 'id' | 'title' | 'date' | 'weekdays' | 'itemKind'>,
  done: boolean,
): TodoView {
  return {
    id: todo.id,
    title: todo.title,
    date: todo.date,
    weekdays: todo.weekdays === null ? null : fromWeekdayBits(todo.weekdays),
    item: todo.itemKind,
    done,
  };
}
