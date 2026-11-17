// 회원이 소식을 마지막으로 본 시각 칸과, 지난 방문 기록을 날짜로 지울 room_visits(day) 색인을 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNews1794933664290 implements MigrationInterface {
  name = 'AddNews1794933664290';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`news_seen_at\` datetime(3) NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_3c736c46d0a089b9b45fca3f26\` ON \`room_visits\` (\`day\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_3c736c46d0a089b9b45fca3f26\` ON \`room_visits\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`news_seen_at\``,
    );
  }
}
