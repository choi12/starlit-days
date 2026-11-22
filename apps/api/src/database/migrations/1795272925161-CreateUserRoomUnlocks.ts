// 회원이 별로 산 방 꾸미기 아이템 표(회원을 지우면 같이 지워진다)를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserRoomUnlocks1795272925161 implements MigrationInterface {
  name = 'CreateUserRoomUnlocks1795272925161';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_room_unlocks\` (\`user_id\` int UNSIGNED NOT NULL, \`part\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`name\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`price\` smallint UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, PRIMARY KEY (\`user_id\`, \`part\`, \`name\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_room_unlocks\` ADD CONSTRAINT \`FK_50a1ca9127ff7f58c33d0c691e1\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_room_unlocks\` DROP FOREIGN KEY \`FK_50a1ca9127ff7f58c33d0c691e1\``,
    );
    await queryRunner.query(`DROP TABLE \`user_room_unlocks\``);
  }
}
