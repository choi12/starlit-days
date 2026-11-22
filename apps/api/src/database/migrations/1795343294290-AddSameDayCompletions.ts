// 끝낸 기록에 그날 체크인지(same_day)를 더하고, 이미 있는 기록은 체크한 때의 회원의 오늘로 채우는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

// 한 번에 고치는 기록 수
const CHUNK = 500;

export class AddSameDayCompletions1795343294290 implements MigrationInterface {
  name = 'AddSameDayCompletions1795343294290';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`todo_completions\` ADD \`same_day\` tinyint NULL`,
    );
    // 시간대 이름을 SQL(CONVERT_TZ)로 바꾸려면 MySQL 시간대 표가 있어야 해서 여기서 센다.
    // 하루 시각을 고르지 않은 회원은 할 일을 쓸 수 없지만, 있으면 UTC 0시로 나눈다(보유 별을 세던 방식과 같다)
    const rows = (await queryRunner.query(
      `SELECT c.\`todo_id\` AS todoId, DATE_FORMAT(c.\`date\`, '%Y-%m-%d') AS date, c.\`completed_at\` AS completedAt,
        u.\`time_zone\` AS timeZone, u.\`day_start_hour\` AS dayStartHour
        FROM \`todo_completions\` c
        INNER JOIN \`todos\` t ON t.\`id\` = c.\`todo_id\`
        INNER JOIN \`users\` u ON u.\`id\` = t.\`user_id\``,
    )) as {
      todoId: number;
      date: string;
      completedAt: Date;
      timeZone: string | null;
      dayStartHour: number | null;
    }[];
    const sameDay = rows.filter(
      (row) =>
        todayFor(
          row.completedAt,
          row.timeZone ?? 'UTC',
          row.dayStartHour ?? 0,
        ) === row.date,
    );
    for (let i = 0; i < sameDay.length; i += CHUNK) {
      const chunk = sameDay.slice(i, i + CHUNK);
      await queryRunner.query(
        `UPDATE \`todo_completions\` SET \`same_day\` = 1 WHERE (\`todo_id\`, \`date\`) IN (${chunk.map(() => '(?, ?)').join(', ')})`,
        chunk.flatMap(({ todoId, date }) => [todoId, date]),
      );
    }
    await queryRunner.query(
      `UPDATE \`todo_completions\` SET \`same_day\` = 0 WHERE \`same_day\` IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`todo_completions\` MODIFY \`same_day\` tinyint NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`todo_completions\` DROP COLUMN \`same_day\``,
    );
  }
}

// 그 순간 회원의 오늘(YYYY-MM-DD). 마이그레이션은 뒤에 앱 코드가 바뀌어도 같게 돌아야 해서
// 이 마이그레이션을 쓸 때의 src/todos/days.ts todayFor를 옮겨 둔다
function todayFor(now: Date, timeZone: string, dayStartHour: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  const date = `${part('year')}-${part('month')}-${part('day')}`;
  if (Number(part('hour')) >= dayStartHour) return date;
  const time = Date.parse(`${date}T00:00:00Z`) - 24 * 60 * 60_000;
  return new Date(time).toISOString().slice(0, 10);
}
