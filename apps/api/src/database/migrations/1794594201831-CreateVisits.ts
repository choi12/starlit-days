// 소개 사이트의 방문을 세는 visits 표를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVisits1794594201831 implements MigrationInterface {
  name = 'CreateVisits1794594201831';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`visits\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`utm_source\` varchar(100) NULL, \`utm_medium\` varchar(100) NULL, \`utm_campaign\` varchar(100) NULL, \`utm_content\` varchar(100) NULL, \`created_at\` datetime(3) NOT NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE \`visits\``);
  }
}
