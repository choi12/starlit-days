// 할 일로 받는 별을 센다. 별은 그날 체크로만 받고, 끝낸 날 하루에 shared DAILY_STAR_CAP개까지다
import { DAILY_STAR_CAP } from '@starlit-days/shared';
import type { EntityManager } from 'typeorm';
import { TodoCompletion } from './todo-completion.entity.js';

// 회원이 받은 별 수(유리병의 별). 끝낸 날마다 그날 체크를 DAILY_STAR_CAP개까지 센 합이다. 지운 할 일의 기록도 센다
export async function earnedStars(
  manager: EntityManager,
  userId: number,
): Promise<number> {
  const days = await manager
    .createQueryBuilder(TodoCompletion, 'completion')
    .innerJoin('completion.todo', 'todo')
    .select('COUNT(*)', 'count')
    .where('todo.userId = :userId', { userId })
    .andWhere('completion.sameDay = TRUE')
    .groupBy('completion.date')
    // MySQL 드라이버는 COUNT 결과(BIGINT)를 글자로 준다
    .getRawMany<{ count: string }>();
  return days.reduce(
    (sum, { count }) => sum + Math.min(Number(count), DAILY_STAR_CAP),
    0,
  );
}

// 그날(date) 체크로 별을 받은 할 일 번호. 그날 체크 가운데 체크한 차례로 DAILY_STAR_CAP번째까지라
// earnedStars가 그날 센 별과 수가 같다. 지운 할 일의 체크도 차례에 든다
export async function starredTodos(
  manager: EntityManager,
  userId: number,
  date: string,
): Promise<Set<number>> {
  const rows = await manager
    .createQueryBuilder(TodoCompletion, 'completion')
    .innerJoin('completion.todo', 'todo')
    .select('completion.todoId', 'todoId')
    .where('todo.userId = :userId', { userId })
    .andWhere('completion.date = :date', { date })
    .andWhere('completion.sameDay = TRUE')
    .orderBy('completion.completedAt')
    .addOrderBy('completion.todoId')
    .limit(DAILY_STAR_CAP)
    .getRawMany<{ todoId: number }>();
  return new Set(rows.map(({ todoId }) => todoId));
}
