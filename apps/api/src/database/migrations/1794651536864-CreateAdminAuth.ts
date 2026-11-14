// 관리자 패스키 로그인의 표(관리자, 패스키, 세션, 등록 링크, 로그인 챌린지)를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdminAuth1794651536864 implements MigrationInterface {
  name = 'CreateAdminAuth1794651536864';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`admins\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`name\` varchar(64) NOT NULL, \`webauthn_user_id\` char(86) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`created_at\` datetime(3) NOT NULL, UNIQUE INDEX \`IDX_eb3faa75323e2738a5a2bd8f8b\` (\`name\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`admin_enrollments\` (\`token_hash\` char(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`admin_id\` int UNSIGNED NOT NULL, \`replace_passkeys\` tinyint NOT NULL, \`challenge\` varchar(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NULL, \`expires_at\` datetime(3) NOT NULL, PRIMARY KEY (\`token_hash\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`admin_passkeys\` (\`id\` varchar(1364) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`admin_id\` int UNSIGNED NOT NULL, \`public_key\` blob NOT NULL, \`counter\` int UNSIGNED NOT NULL, \`transports\` json NOT NULL, \`created_at\` datetime(3) NOT NULL, \`last_used_at\` datetime(3) NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`admin_login_challenges\` (\`token_hash\` char(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`challenge\` varchar(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`expires_at\` datetime(3) NOT NULL, PRIMARY KEY (\`token_hash\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`admin_sessions\` (\`token_hash\` char(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`admin_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, \`last_seen_at\` datetime(3) NOT NULL, PRIMARY KEY (\`token_hash\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`admin_enrollments\` ADD CONSTRAINT \`FK_00f5fcdc1423f4d6c3014c7709d\` FOREIGN KEY (\`admin_id\`) REFERENCES \`admins\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`admin_passkeys\` ADD CONSTRAINT \`FK_623cf615cf5a3e2f267fbf45146\` FOREIGN KEY (\`admin_id\`) REFERENCES \`admins\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`admin_sessions\` ADD CONSTRAINT \`FK_52683d67b3d122a8867d745beb6\` FOREIGN KEY (\`admin_id\`) REFERENCES \`admins\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`admin_sessions\` DROP FOREIGN KEY \`FK_52683d67b3d122a8867d745beb6\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`admin_passkeys\` DROP FOREIGN KEY \`FK_623cf615cf5a3e2f267fbf45146\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`admin_enrollments\` DROP FOREIGN KEY \`FK_00f5fcdc1423f4d6c3014c7709d\``,
    );
    await queryRunner.query(`DROP TABLE \`admin_sessions\``);
    await queryRunner.query(`DROP TABLE \`admin_login_challenges\``);
    await queryRunner.query(`DROP TABLE \`admin_passkeys\``);
    await queryRunner.query(`DROP TABLE \`admin_enrollments\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_eb3faa75323e2738a5a2bd8f8b\` ON \`admins\``,
    );
    await queryRunner.query(`DROP TABLE \`admins\``);
  }
}
