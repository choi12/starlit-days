// 사전 신청을 저장하는 signups 표를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSignups1794584877995 implements MigrationInterface {
  name = 'CreateSignups1794584877995';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`signups\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`email\` varchar(254) COLLATE "utf8mb4_bin" NOT NULL, \`goal\` varchar(20) NULL, \`newsletter_opt_in\` tinyint NOT NULL, \`newsletter_consent_at\` datetime(3) NULL, \`utm_source\` varchar(100) NULL, \`utm_medium\` varchar(100) NULL, \`utm_campaign\` varchar(100) NULL, \`utm_content\` varchar(100) NULL, \`consent_version\` varchar(20) NOT NULL, \`created_at\` datetime(3) NOT NULL, UNIQUE INDEX \`IDX_290d891ad0759eb9328d0470ab\` (\`email\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_290d891ad0759eb9328d0470ab\` ON \`signups\``,
    );
    await queryRunner.query(`DROP TABLE \`signups\``);
  }
}
