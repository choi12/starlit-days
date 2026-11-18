// 회원 신고와 관리자 처리 결과를 담는 reports 표를 만들고, 관리자가 닉네임을 지웠는지 users에 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReports1794963823005 implements MigrationInterface {
  name = 'AddReports1794963823005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`reports\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`reporter_id\` int UNSIGNED NULL, \`reported_id\` int UNSIGNED NULL, \`source\` varchar(16) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`reason\` varchar(32) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`nickname\` varchar(8) NULL, \`body\` varchar(50) NULL, \`guestbook_entry_id\` int UNSIGNED NULL, \`created_at\` datetime(3) NOT NULL, \`closed_at\` datetime(3) NULL, \`closed_by\` varchar(64) NULL, \`removed_body\` tinyint NOT NULL DEFAULT 0, \`removed_nickname\` tinyint NOT NULL DEFAULT 0, INDEX \`IDX_a4f4f08ca7392c630494d1a77f\` (\`reported_id\`), INDEX \`IDX_af0a925beec5a5b2a8e65b709d\` (\`reporter_id\`, \`created_at\`), INDEX \`IDX_7cbf2d207fcb2c8932deec2c3f\` (\`closed_at\`, \`id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`nickname_removed\` tinyint NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` ADD CONSTRAINT \`FK_9459b9bf907a3807ef7143d2ead\` FOREIGN KEY (\`reporter_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` ADD CONSTRAINT \`FK_a4f4f08ca7392c630494d1a77f7\` FOREIGN KEY (\`reported_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` ADD CONSTRAINT \`FK_68039310031a06659b4ea4a097f\` FOREIGN KEY (\`guestbook_entry_id\`) REFERENCES \`guestbook_entries\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`reports\` DROP FOREIGN KEY \`FK_68039310031a06659b4ea4a097f\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` DROP FOREIGN KEY \`FK_a4f4f08ca7392c630494d1a77f7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` DROP FOREIGN KEY \`FK_9459b9bf907a3807ef7143d2ead\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`nickname_removed\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_7cbf2d207fcb2c8932deec2c3f\` ON \`reports\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_af0a925beec5a5b2a8e65b709d\` ON \`reports\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_a4f4f08ca7392c630494d1a77f\` ON \`reports\``,
    );
    await queryRunner.query(`DROP TABLE \`reports\``);
  }
}
