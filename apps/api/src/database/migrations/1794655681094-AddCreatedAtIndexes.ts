// 관리자 지표가 기간으로 찾는 visits·signups 표의 created_at에 색인을 두는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCreatedAtIndexes1794655681094 implements MigrationInterface {
  name = 'AddCreatedAtIndexes1794655681094';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX \`IDX_2ec3257729456d9dcdf9fa9efa\` ON \`signups\` (\`created_at\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_0ba56853e0fa76da88a205cc53\` ON \`visits\` (\`created_at\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_0ba56853e0fa76da88a205cc53\` ON \`visits\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_2ec3257729456d9dcdf9fa9efa\` ON \`signups\``,
    );
  }
}
