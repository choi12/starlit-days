// 회원마다 오늘 창문 불이 켜졌는지(그 회원의 오늘 날짜로 끝낸 할 일이 있는지) 센다. 「이웃」 탭 건물과 친구 목록이 같이 쓴다
import { Brackets, type EntityManager, In } from 'typeorm';
import { User } from '../users/user.entity.js';
import { todayFor } from './days.js';
import { TodoCompletion } from './todo-completion.entity.js';
import { Todo } from './todo.entity.js';

// 불이 켜진 회원 번호. 오늘은 그 회원의 시간대·하루 시각으로 세고, 지운 할 일의 기록도 센다.
// 하루 시각을 아직 고르지 않은 회원은 할 일이 없어 꺼져 있다
export async function litToday(
  manager: EntityManager,
  ids: number[],
  now: Date,
): Promise<Set<number>> {
  const lit = new Set<number>();
  if (ids.length === 0) return lit;
  const members = await manager.find(User, {
    select: { id: true, timeZone: true, dayStartHour: true },
    where: { id: In(ids) },
  });
  const days = members.flatMap(({ id, timeZone, dayStartHour }) =>
    timeZone === null || dayStartHour === null
      ? []
      : [{ id, today: todayFor(now, timeZone, dayStartHour) }],
  );
  if (days.length === 0) return lit;
  const rows = await manager
    .createQueryBuilder(TodoCompletion, 'completion')
    .innerJoin(Todo, 'todo', 'todo.id = completion.todoId')
    .select('todo.userId', 'id')
    .distinct(true)
    .where(
      new Brackets((either) =>
        days.forEach(({ id, today }, i) =>
          either.orWhere(
            `(todo.userId = :member${i} AND completion.date = :today${i})`,
            { [`member${i}`]: id, [`today${i}`]: today },
          ),
        ),
      ),
    )
    .getRawMany<{ id: number }>();
  for (const { id } of rows) lit.add(id);
  return lit;
}
