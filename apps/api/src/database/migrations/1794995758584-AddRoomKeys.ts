// 회원마다 다른 회원이 방을 여는 무작위 방 열쇠(room_key)를 더하고 이미 있는 회원을 채우는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRoomKeys1794995758584 implements MigrationInterface {
  name = 'AddRoomKeys1794995758584';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`room_key\` char(16) CHARACTER SET "ascii" COLLATE "ascii_bin" NULL`,
    );
    // 가입할 때 서버가 만드는 값(newRoomKey)과 같이 무작위 12바이트를 base64url로 쓴 16자다
    await queryRunner.query(
      `UPDATE \`users\` SET \`room_key\` = REPLACE(REPLACE(TO_BASE64(RANDOM_BYTES(12)), '+', '-'), '/', '_')`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` MODIFY \`room_key\` char(16) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD UNIQUE INDEX \`IDX_6998c8617e0a3d368e88ab2b3b\` (\`room_key\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP INDEX \`IDX_6998c8617e0a3d368e88ab2b3b\``,
    );
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`room_key\``);
  }
}
