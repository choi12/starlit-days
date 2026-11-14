// 관리자 접속기록을 담는 starlit_audit.admin_access_logs 표를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdminAccessLogs1794659992190 implements MigrationInterface {
  name = 'CreateAdminAccessLogs1794659992190';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`starlit_audit\`.\`admin_access_logs\` (\`id\` bigint UNSIGNED NOT NULL AUTO_INCREMENT, \`created_at\` datetime(3) NOT NULL, \`admin_id\` int UNSIGNED NOT NULL, \`admin_name\` varchar(64) NOT NULL, \`ip\` varchar(45) NOT NULL, \`action\` varchar(40) NOT NULL, \`detail\` varchar(100) NULL, \`signup_ids\` json NOT NULL, INDEX \`IDX_45d9f92b1639b85d105abb9e17\` (\`created_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_45d9f92b1639b85d105abb9e17\` ON \`starlit_audit\`.\`admin_access_logs\``,
    );
    await queryRunner.query(
      `DROP TABLE \`starlit_audit\`.\`admin_access_logs\``,
    );
  }
}
