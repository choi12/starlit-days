// 회원의 나·펫 모습 표(회원을 지우면 같이 지워진다)를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserAvatars1794748920069 implements MigrationInterface {
  name = 'CreateUserAvatars1794748920069';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_avatars\` (\`user_id\` int UNSIGNED NOT NULL, \`sex\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`skin\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`hair\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`hair_color\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`top\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`top_color\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`bottom\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`bottom_color\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`shoes\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`shoes_color\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`pet\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`created_at\` datetime(3) NOT NULL, \`updated_at\` datetime(3) NOT NULL, PRIMARY KEY (\`user_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_avatars\` ADD CONSTRAINT \`FK_2681c26ee00a969a6143ab8d38c\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_avatars\` DROP FOREIGN KEY \`FK_2681c26ee00a969a6143ab8d38c\``,
    );
    await queryRunner.query(`DROP TABLE \`user_avatars\``);
  }
}
