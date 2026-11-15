// 회원의 하루가 바뀌는 시각과 기기 시간대 칸을 더하는 마이그레이션(기존 회원은 비어 있어 앱이 고르는 화면으로 보낸다)
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserDaySettings1794785233440 implements MigrationInterface {
  name = 'AddUserDaySettings1794785233440';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`day_start_hour\` tinyint UNSIGNED NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`time_zone\` varchar(64) CHARACTER SET "ascii" COLLATE "ascii_bin" NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`time_zone\``);
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`day_start_hour\``,
    );
  }
}
