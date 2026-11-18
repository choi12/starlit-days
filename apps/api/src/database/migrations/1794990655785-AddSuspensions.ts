// 회원 정지 기록 user_suspensions와 지운 계정의 다시 가입 막기 signup_blocks 표를 만들고, 신고에 지울 때(purge_after)를 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSuspensions1794990655785 implements MigrationInterface {
  name = 'AddSuspensions1794990655785';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`signup_blocks\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`subject_hash\` char(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`blocked_until\` datetime(3) NOT NULL, \`cause\` varchar(16) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`created_at\` datetime(3) NOT NULL, INDEX \`IDX_52a791ca59f8cfdebebf5e6416\` (\`subject_hash\`), INDEX \`IDX_8bf49bf38a1409b36b198f4462\` (\`blocked_until\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`user_suspensions\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`user_id\` int UNSIGNED NULL, \`reason\` varchar(32) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`starts_at\` datetime(3) NOT NULL, \`ends_at\` datetime(3) NOT NULL, \`created_by\` varchar(64) NOT NULL, \`lifted_at\` datetime(3) NULL, \`lifted_by\` varchar(64) NULL, \`purge_after\` datetime(3) NULL, INDEX \`IDX_55a6b6331f0d87e6a506ba2085\` (\`purge_after\`), INDEX \`IDX_49761f3b985794a83879587d82\` (\`user_id\`, \`ends_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` ADD \`purge_after\` datetime(3) NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_6c9c23d757d817b0fcb48ffa6e\` ON \`reports\` (\`purge_after\`)`,
    );
    // 이미 신고당한 회원이 탈퇴한 줄은 탈퇴한 때를 몰라서 지금부터 1년 둔다
    await queryRunner.query(
      `UPDATE \`reports\` SET \`purge_after\` = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 1 YEAR) WHERE \`reported_id\` IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_suspensions\` ADD CONSTRAINT \`FK_b21b100ed94edf1c80fd895cd20\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_suspensions\` DROP FOREIGN KEY \`FK_b21b100ed94edf1c80fd895cd20\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_6c9c23d757d817b0fcb48ffa6e\` ON \`reports\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`reports\` DROP COLUMN \`purge_after\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_49761f3b985794a83879587d82\` ON \`user_suspensions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_55a6b6331f0d87e6a506ba2085\` ON \`user_suspensions\``,
    );
    await queryRunner.query(`DROP TABLE \`user_suspensions\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_8bf49bf38a1409b36b198f4462\` ON \`signup_blocks\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_52a791ca59f8cfdebebf5e6416\` ON \`signup_blocks\``,
    );
    await queryRunner.query(`DROP TABLE \`signup_blocks\``);
  }
}
