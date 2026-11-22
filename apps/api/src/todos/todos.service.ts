// 회원의 할 일을 날짜별로 보여 주고, 만들기·고치기·지우기·체크와 지난 할 일을 오늘로 옮기기를 맡는다
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { RoomItemKind } from '@starlit-days/pixel-art';
import { Brackets, DataSource, IsNull, Repository } from 'typeorm';
import { isDuplicateEntry } from '../common/mysql-errors.js';
import { User } from '../users/user.entity.js';
import {
  fromWeekdayBits,
  isoWeekday,
  toWeekdayBits,
  todayFor,
} from './days.js';
import { freeSlot, lockItems } from './item-slots.js';
import { starredTodos } from './stars.js';
import type { CreateTodo, UpdateTodo } from './todo-bodies.js';
import { TodoCompletion } from './todo-completion.entity.js';
import { Todo } from './todo.entity.js';

// date는 한 번짜리면 그날, 반복이면 시작한 날이다. weekdays가 null이면 한 번짜리다.
// item은 반복 할 일로 키우는 물건이다(한 번짜리와 물건을 고르기 전에 만든 반복 할 일은 null).
// done은 목록의 날짜에 끝냈는지, sameDay는 그 체크가 그날 한 체크(그날 체크, 물건이 자란다)인지,
// star는 그 체크로 별을 받았는지(그날 체크 가운데 체크한 차례로 하루 10번째까지)다. 끝내지 않았으면 둘 다 false다
export type TodoView = {
  id: number;
  title: string;
  date: string;
  weekdays: number[] | null;
  item: RoomItemKind | null;
  done: boolean;
  sameDay: boolean;
  star: boolean;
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
    const starred = await starredTodos(this.dataSource.manager, userId, day);
    return {
      today,
      date: day,
      todos: todos.map((todo) =>
        toView(todo, todo.completions?.[0], starred.has(todo.id)),
      ),
      overdue: overdue.map((todo) => toView(todo)),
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
      return toView({ id: identifiers[0].id as number, ...values });
    }
    const kind = values.itemKind;
    return this.dataSource.transaction('READ COMMITTED', async (manager) => {
      await lockItems(manager, userId);
      const itemSlot = await freeSlot(manager, userId, kind);
      const { identifiers } = await manager.insert(Todo, {
        ...values,
        itemSlot,
      });
      return toView({ id: identifiers[0].id as number, ...values });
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

  // 회원에게서는 사라지고 끝낸 기록은 남는다. 이미 지운 할 일을 다시 지워도 성공이다.
  // 물건은 자란 날(그날 체크)이 있으면 「지운 습관」으로 남고, 없으면 방 칸과 모은 물건에서 같이 없앤다.
  // 같은 할 일의 체크가 할 일 행을 공유 잠금으로 읽으므로, 쓰기 잠금으로 읽어 그 체크가 끝난 뒤 자란 날을 센다
  async remove(userId: number, id: number): Promise<void> {
    await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      // 물건 칸을 정하는 다른 요청과 같은 차례(회원 → 할 일)로 잠근다
      await lockItems(manager, userId);
      const todo = await manager.findOne(Todo, {
        where: { id, userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!todo) throw new NotFoundException({ error: 'not-found' });
      if (todo.deletedAt !== null) return;
      const grown =
        todo.itemKind !== null &&
        (await manager.existsBy(TodoCompletion, { todoId: id, sameDay: true }));
      await manager.update(
        Todo,
        { id },
        {
          deletedAt: new Date(),
          ...(todo.itemKind !== null &&
            !grown && { itemKind: null, itemSlot: null }),
        },
      );
    });
  }

  // 지난 날은 언제든, 앞으로 올 날은 체크하지 않는다. 한 번짜리는 그 날짜에만,
  // 반복은 시작한 날부터 지금 고른 요일에만 체크한다. 이미 체크했으면 그대로 성공이다(그날 체크인지도 처음 체크한 그대로다).
  // 오늘 날짜의 체크는 그날 체크로 남겨 별과 물건 자라기를 받고, 지난 날 체크는 기록으로만 남는다
  async complete(userId: number, id: number, date: string): Promise<void> {
    const today = await this.today(userId);
    if (date > today) {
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
          sameDay: date === today,
        });
      } catch (error) {
        if (!isDuplicateEntry(error)) throw error;
      }
    });
    await this.recountLastCompleted(userId);
  }

  // 체크를 취소하면 그날 기록을 지운다. 기록이 없어도 성공이다
  async uncomplete(userId: number, id: number, date: string): Promise<void> {
    if (!(await this.todos.existsBy({ id, userId, deletedAt: IsNull() }))) {
      throw new NotFoundException({ error: 'not-found' });
    }
    await this.completions.delete({ todoId: id, date });
    await this.recountLastCompleted(userId);
  }

  // 이웃 후보를 가리는 회원의 마지막으로 끝낸 시각을 끝낸 기록에서 다시 센다. 체크 트랜잭션이 끝난 뒤에 한다
  // (안에서 회원 행을 쓰면 할 일 → 회원 차례로 잠가 물건 칸 잠금의 회원 → 할 일 차례와 엇갈린다).
  // 여기서 실패해도 같은 체크·취소를 다시 하면 맞춰진다
  private async recountLastCompleted(userId: number): Promise<void> {
    const latest = this.completions
      .createQueryBuilder('completion')
      .select('MAX(completion.completedAt)')
      .innerJoin('completion.todo', 'todo')
      .where('todo.userId = :userId')
      .getQuery();
    await this.users
      .createQueryBuilder()
      .update()
      .set({ lastCompletedAt: () => `(${latest})` })
      .where('id = :userId', { userId })
      .execute();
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

function isScheduled(todo: Todo, date: string): boolean {
  if (todo.weekdays === null) return date === todo.date;
  return (
    date >= todo.date &&
    (todo.weekdays & toWeekdayBits([isoWeekday(date)])) !== 0
  );
}

// completion은 목록의 날짜에 끝낸 기록이고, star는 그 체크로 별을 받았는지다
function toView(
  todo: Pick<Todo, 'id' | 'title' | 'date' | 'weekdays' | 'itemKind'>,
  completion?: Pick<TodoCompletion, 'sameDay'>,
  star = false,
): TodoView {
  return {
    id: todo.id,
    title: todo.title,
    date: todo.date,
    weekdays: todo.weekdays === null ? null : fromWeekdayBits(todo.weekdays),
    item: todo.itemKind,
    done: completion !== undefined,
    sameDay: completion?.sameDay ?? false,
    star,
  };
}
