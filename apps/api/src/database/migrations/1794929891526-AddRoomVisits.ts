// 회원이 이웃 방을 구경하고 응원한 것을 방 주인의 하루마다 한 줄로 담는 표를 더하는 마이그레이션(방 주인이나 방문자를 지우면 같이 지워진다)
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRoomVisits1794929891526 implements MigrationInterface {
  name = 'AddRoomVisits1794929891526';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`room_visits\` (\`owner_id\` int UNSIGNED NOT NULL, \`day\` date NOT NULL, \`visitor_id\` int UNSIGNED NOT NULL, \`visited_at\` datetime(3) NOT NULL, \`cheered_at\` datetime(3) NULL, PRIMARY KEY (\`owner_id\`, \`day\`, \`visitor_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`room_visits\` ADD CONSTRAINT \`FK_c40035643f8edc5a6f175ded7e2\` FOREIGN KEY (\`owner_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`room_visits\` ADD CONSTRAINT \`FK_8f9493c6bfad9b7a24dadb81cb5\` FOREIGN KEY (\`visitor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`room_visits\` DROP FOREIGN KEY \`FK_8f9493c6bfad9b7a24dadb81cb5\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`room_visits\` DROP FOREIGN KEY \`FK_c40035643f8edc5a6f175ded7e2\``,
    );
    await queryRunner.query(`DROP TABLE \`room_visits\``);
  }
}
