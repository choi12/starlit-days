// 회원이 꾸민 방 표(회원을 지우면 같이 지워진다)를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserRoomStyles1795267038915 implements MigrationInterface {
  name = 'CreateUserRoomStyles1795267038915';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_room_styles\` (\`user_id\` int UNSIGNED NOT NULL, \`wall\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`pattern\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`floor\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`rug\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`curtain\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`created_at\` datetime(3) NOT NULL, \`updated_at\` datetime(3) NOT NULL, PRIMARY KEY (\`user_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_room_styles\` ADD CONSTRAINT \`FK_beaeb9c728e96c5b58ef5e75251\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_room_styles\` DROP FOREIGN KEY \`FK_beaeb9c728e96c5b58ef5e75251\``,
    );
    await queryRunner.query(`DROP TABLE \`user_room_styles\``);
  }
}
