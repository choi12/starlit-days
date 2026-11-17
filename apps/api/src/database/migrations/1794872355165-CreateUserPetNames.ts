// 회원이 펫(종류)마다 지은 이름 표(회원을 지우면 같이 지워진다)를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserPetNames1794872355165 implements MigrationInterface {
  name = 'CreateUserPetNames1794872355165';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_pet_names\` (\`user_id\` int UNSIGNED NOT NULL, \`pet\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NOT NULL, \`name\` varchar(8) NULL, \`created_at\` datetime(3) NOT NULL, \`updated_at\` datetime(3) NOT NULL, PRIMARY KEY (\`user_id\`, \`pet\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_pet_names\` ADD CONSTRAINT \`FK_3526332873d70d958c6b2d9dc68\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_pet_names\` DROP FOREIGN KEY \`FK_3526332873d70d958c6b2d9dc68\``,
    );
    await queryRunner.query(`DROP TABLE \`user_pet_names\``);
  }
}
