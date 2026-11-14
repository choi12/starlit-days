// 앱 회원·로그인 수단·세션 표를 만들고, 관리자 접속기록에 회원 번호 칸을 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsers1794695491820 implements MigrationInterface {
  name = 'CreateUsers1794695491820';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`users\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`created_at\` datetime(3) NOT NULL, \`age_confirmed_at\` datetime(3) NOT NULL, \`last_login_at\` datetime(3) NOT NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`user_identities\` (\`provider\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`subject\` varchar(255) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`user_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, PRIMARY KEY (\`provider\`, \`subject\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`user_sessions\` (\`token_hash\` char(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`user_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, INDEX \`IDX_3c7d38f304121da68fb6b04c01\` (\`created_at\`), PRIMARY KEY (\`token_hash\`)) ENGINE=InnoDB`,
    );
    // 이미 있는 기록을 빈 배열로 채우려고 기본값을 붙여 더한 뒤 뺀다. 마이그레이션 계정은 starlit_audit에 UPDATE 권한이 없고,
    // TypeORM은 MySQL 식 기본값을 읽지 못해 남겨 두면 엔티티와 늘 다르다고 본다
    await queryRunner.query(
      `ALTER TABLE \`starlit_audit\`.\`admin_access_logs\` ADD \`user_ids\` json NOT NULL DEFAULT (JSON_ARRAY())`,
    );
    await queryRunner.query(
      `ALTER TABLE \`starlit_audit\`.\`admin_access_logs\` ALTER COLUMN \`user_ids\` DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_identities\` ADD CONSTRAINT \`FK_bf5fe01eb8cad7114b4c371cdc7\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_sessions\` ADD CONSTRAINT \`FK_e9658e959c490b0a634dfc54783\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_sessions\` DROP FOREIGN KEY \`FK_e9658e959c490b0a634dfc54783\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_identities\` DROP FOREIGN KEY \`FK_bf5fe01eb8cad7114b4c371cdc7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`starlit_audit\`.\`admin_access_logs\` DROP COLUMN \`user_ids\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_3c7d38f304121da68fb6b04c01\` ON \`user_sessions\``,
    );
    await queryRunner.query(`DROP TABLE \`user_sessions\``);
    await queryRunner.query(`DROP TABLE \`user_identities\``);
    await queryRunner.query(`DROP TABLE \`users\``);
  }
}
