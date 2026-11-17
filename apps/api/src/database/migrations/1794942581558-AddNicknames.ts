// 회원 닉네임 칸과, 회원이 동의한 이용 규칙 판을 담는 user_rule_agreements 표를 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNicknames1794942581558 implements MigrationInterface {
  name = 'AddNicknames1794942581558';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_rule_agreements\` (\`user_id\` int UNSIGNED NOT NULL, \`version\` varchar(10) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`agreed_at\` datetime(3) NOT NULL, PRIMARY KEY (\`user_id\`, \`version\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`nickname\` varchar(8) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_rule_agreements\` ADD CONSTRAINT \`FK_3c980ef1b98d9e826f5aeacf575\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_rule_agreements\` DROP FOREIGN KEY \`FK_3c980ef1b98d9e826f5aeacf575\``,
    );
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`nickname\``);
    await queryRunner.query(`DROP TABLE \`user_rule_agreements\``);
  }
}
