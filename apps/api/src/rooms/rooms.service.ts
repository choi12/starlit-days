// 회원의 방에 보일 것(유리병에 든 별 수, 방에 놓인 키울 물건, 방 꾸미기)을 할 일과 끝낸 기록·꾸미기 표에서 읽고, 모은 물건을 칸에 놓고 빼며,
// 방 꾸미기 아이템을 모은 별로 사고 산 아이템으로 꾸민 방을 저장한다
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DEFAULT_ROOM_STYLE,
  ROOM_ITEM_SLOTS,
  type RoomItemKind,
  type RoomStyle,
  type RoomStylePart,
  roomStylePrice,
} from '@starlit-days/pixel-art';
import {
  DataSource,
  type EntityManager,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { isDeadlock } from '../common/mysql-errors.js';
import { DAILY_STAR_CAP } from '@starlit-days/shared';
import { todayFor } from '../todos/days.js';
import { lockItems } from '../todos/item-slots.js';
import { TodoCompletion } from '../todos/todo-completion.entity.js';
import { Todo } from '../todos/todo.entity.js';
import { User } from '../users/user.entity.js';
import { UserRoomStyle } from './user-room-style.entity.js';
import { UserRoomUnlock } from './user-room-unlock.entity.js';

// 방의 칸에 놓인 물건. days는 그 할 일을 끝낸 날 수다. 단계는 그림에 묶여 있어 앱이 정한다
export type RoomItem = {
  kind: RoomItemKind;
  slot: number;
  days: number;
};

// stars는 지금까지 끝낸 기록 수다. 병 하나에 드는 별 수는 그림에 묶여 있어 앱이 병으로 나눈다.
// style은 방 주인이 꾸민 방이고, 꾸미지 않았으면 기본 꾸미기다
export type Room = {
  stars: number;
  items: RoomItem[];
  style: RoomStyle;
};

// 회원이 모은 별로 산 방 꾸미기 아이템 하나
export type RoomUnlock = { part: RoomStylePart; name: string };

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
    @InjectRepository(Todo) private readonly todos: Repository<Todo>,
    @InjectRepository(UserRoomStyle)
    private readonly styles: Repository<UserRoomStyle>,
    @InjectRepository(UserRoomUnlock)
    private readonly unlockRows: Repository<UserRoomUnlock>,
    private readonly dataSource: DataSource,
  ) {}

  // 지운 할 일의 기록과 물건도 센다(모은 별과 물건이 할 일을 지워도 사라지지 않는다)
  async room(userId: number): Promise<Room> {
    const [stars, items, style] = await Promise.all([
      earnedStars(this.dataSource.manager, userId),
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
      this.styles.findOneBy({ userId }),
    ]);
    return {
      stars,
      items: items.map(({ kind, slot, days }) => ({
        kind,
        slot,
        days: Number(days),
      })),
      style: style ? toRoomStyle(style) : DEFAULT_ROOM_STYLE,
    };
  }

  // 꾸미기를 사는 데 쓸 수 있게 모은 별(하루 상한을 둔 별). 남은 별은 이것에서 쓴 별을 뺀 것이다
  balanceStars(userId: number): Promise<number> {
    return balanceStars(this.dataSource.manager, userId);
  }

  // 산 아이템(산 차례)과 쓴 별(산 때 치른 별의 합)
  async unlocks(
    userId: number,
  ): Promise<{ unlocks: RoomUnlock[]; spent: number }> {
    const rows = await this.unlockRows.find({
      where: { userId },
      order: { createdAt: 'ASC', part: 'ASC', name: 'ASC' },
    });
    return {
      unlocks: rows.map(({ part, name }) => ({ part, name })),
      spent: rows.reduce((sum, row) => sum + row.price, 0),
    };
  }

  // 아이템 하나를 모은 별로 산다. 이미 샀으면 그대로이고, 남은 별(모은 별 − 쓴 별)이 값보다 적으면 409 not-enough-stars다.
  // 회원 행을 쓰기 잠금으로 읽어 한 회원의 사기가 차례로 돈다(READ COMMITTED라 잠금을 얻은 뒤 세는 쓴 별에 먼저 끝난 사기가 들어간다).
  // 다른 잠그는 요청과 엇갈려 교착으로 되돌려지면 처음부터 한 번 다시 한다
  async unlock(
    userId: number,
    part: RoomStylePart,
    name: string,
    price: number,
  ): Promise<void> {
    const run = () =>
      this.dataSource.transaction('READ COMMITTED', async (manager) => {
        const user = await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        // 세션 검사 뒤 계정이 지워진 요청
        if (!user)
          throw new UnauthorizedException({ error: 'unauthenticated' });
        if (await manager.existsBy(UserRoomUnlock, { userId, part, name }))
          return;
        const earned = await balanceStars(manager, userId);
        const spent = await spentStars(manager, userId);
        if (earned - spent < price)
          throw new ConflictException({ error: 'not-enough-stars' });
        await manager.insert(UserRoomUnlock, {
          userId,
          part,
          name,
          price,
          createdAt: new Date(),
        });
      });
    try {
      await run();
    } catch (error) {
      if (!isDeadlock(error)) throw error;
      await run();
    }
  }

  // 처음 꾸미면 만들고, 다시 꾸미면 처음 꾸민 때는 두고 바꾼다. 값이 있는 아이템은 산 것만 고를 수 있어서,
  // 사지 않은 아이템이 하나라도 있으면 409 locked이고 저장하지 않는다
  async saveStyle(userId: number, style: RoomStyle): Promise<void> {
    const owned = new Set(
      (await this.unlockRows.findBy({ userId })).map(
        ({ part, name }) => `${part}:${name}`,
      ),
    );
    const locked = (Object.keys(style) as RoomStylePart[]).some(
      (part) =>
        (roomStylePrice(part, style[part]) ?? 0) > 0 &&
        !owned.has(`${part}:${style[part]}`),
    );
    if (locked) throw new ConflictException({ error: 'locked' });
    const now = new Date();
    await this.styles
      .createQueryBuilder()
      .insert()
      .values({ userId, ...style, createdAt: now, updatedAt: now })
      .orUpdate(
        ['wall', 'pattern', 'floor', 'rug', 'curtain', 'updated_at'],
        ['user_id'],
      )
      .execute();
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

// 회원이 모은 별(끝낸 기록 수). 지운 할 일의 기록도 센다
async function earnedStars(
  manager: EntityManager,
  userId: number,
): Promise<number> {
  const row = await manager
    .createQueryBuilder(TodoCompletion, 'completion')
    .innerJoin('completion.todo', 'todo')
    .select('COUNT(*)', 'stars')
    .where('todo.userId = :userId', { userId })
    // MySQL 드라이버는 COUNT 결과(BIGINT)를 글자로 준다
    .getRawOne<{ stars: string }>();
  return Number(row?.stars ?? 0);
}

// 꾸미기를 사는 데 쓸 수 있게 모은 별. 실제로 체크한 때를 회원의 하루(시간대·하루 시각)로 나눠 하루에 shared DAILY_STAR_CAP개까지만 센다.
// 지운 할 일의 기록도 세고, 하루 시각을 아직 고르지 않았으면 UTC 0시로 나눈다. 유리병의 별(earnedStars)은 모두 센다
async function balanceStars(
  manager: EntityManager,
  userId: number,
): Promise<number> {
  const [user, rows] = await Promise.all([
    manager.findOne(User, {
      where: { id: userId },
      select: { id: true, timeZone: true, dayStartHour: true },
    }),
    manager
      .createQueryBuilder(TodoCompletion, 'completion')
      .innerJoin('completion.todo', 'todo')
      .select([
        'completion.todoId',
        'completion.date',
        'completion.completedAt',
      ])
      .where('todo.userId = :userId', { userId })
      .getMany(),
  ]);
  const perDay = new Map<string, number>();
  for (const { completedAt } of rows) {
    const day = todayFor(
      completedAt,
      user?.timeZone ?? 'UTC',
      user?.dayStartHour ?? 0,
    );
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  let total = 0;
  for (const count of perDay.values()) total += Math.min(count, DAILY_STAR_CAP);
  return total;
}

// 회원이 아이템을 사는 데 쓴 별
async function spentStars(
  manager: EntityManager,
  userId: number,
): Promise<number> {
  const row = await manager
    .createQueryBuilder(UserRoomUnlock, 'unlock')
    .select('COALESCE(SUM(unlock.price), 0)', 'spent')
    .where('unlock.userId = :userId', { userId })
    // SUM 결과(DECIMAL)도 글자로 준다
    .getRawOne<{ spent: string }>();
  return Number(row?.spent ?? 0);
}

const toRoomStyle = (row: UserRoomStyle): RoomStyle => ({
  wall: row.wall,
  pattern: row.pattern,
  floor: row.floor,
  rug: row.rug,
  curtain: row.curtain,
});
