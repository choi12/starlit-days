// 회원마다 친구가 될 사람을 찾는 핸들(handle)을 더하고 이미 있는 회원을 채우는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHandles1795015882625 implements MigrationInterface {
  name = 'AddHandles1795015882625';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`handle\` varchar(15) CHARACTER SET "ascii" COLLATE "ascii_bin" NULL`,
    );
    // 가입할 때 서버가 만드는 값(newHandle)과 같이 user_ 뒤에 무작위 5바이트를 16진수 10글자로 붙인다
    await queryRunner.query(
      `UPDATE \`users\` SET \`handle\` = CONCAT('user_', LOWER(HEX(RANDOM_BYTES(5))))`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` MODIFY \`handle\` varchar(15) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD UNIQUE INDEX \`IDX_6a7e5f591436179c411f5308a9\` (\`handle\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP INDEX \`IDX_6a7e5f591436179c411f5308a9\``,
    );
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`handle\``);
  }
}
