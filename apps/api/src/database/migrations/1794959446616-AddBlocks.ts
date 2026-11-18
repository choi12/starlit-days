// 회원끼리의 차단을 담는 user_blocks 표를 만들고, 소식의 응원한 이웃을 회원 번호 없이 가리키려고 room_visits의 기본 키를 줄 번호로 바꾸는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBlocks1794959446616 implements MigrationInterface {
  name = 'AddBlocks1794959446616';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_blocks\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`blocker_id\` int UNSIGNED NOT NULL, \`blocked_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, INDEX \`IDX_7a0806a54f0ad9ced3e247cacd\` (\`blocked_id\`), UNIQUE INDEX \`IDX_48667515438e7d0f0fed998b19\` (\`blocker_id\`, \`blocked_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    // owner_id 외래 키가 지금 기본 키 색인을 쓰고 있어서, 기본 키를 지우는 일과 owner_id로 시작하는 고유 색인을 만드는 일을 한 문으로 한다
    // (따로 하면 외래 키에 필요한 색인이 없다는 오류가 난다). 있던 줄에는 번호가 차례로 붙는다
    await queryRunner.query(
      `ALTER TABLE \`room_visits\` DROP PRIMARY KEY, ADD \`id\` int UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, ADD UNIQUE INDEX \`IDX_c5eeedcd143f2c92d2caca7c4e\` (\`owner_id\`, \`day\`, \`visitor_id\`)`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_blocks\` ADD CONSTRAINT \`FK_dfcd8a81016d1de587fbd2d70bf\` FOREIGN KEY (\`blocker_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_blocks\` ADD CONSTRAINT \`FK_7a0806a54f0ad9ced3e247cacd1\` FOREIGN KEY (\`blocked_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_blocks\` DROP FOREIGN KEY \`FK_7a0806a54f0ad9ced3e247cacd1\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_blocks\` DROP FOREIGN KEY \`FK_dfcd8a81016d1de587fbd2d70bf\``,
    );
    // 올릴 때와 같은 이유로 한 문이다
    await queryRunner.query(
      `ALTER TABLE \`room_visits\` DROP COLUMN \`id\`, DROP INDEX \`IDX_c5eeedcd143f2c92d2caca7c4e\`, ADD PRIMARY KEY (\`owner_id\`, \`day\`, \`visitor_id\`)`,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_48667515438e7d0f0fed998b19\` ON \`user_blocks\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_7a0806a54f0ad9ced3e247cacd\` ON \`user_blocks\``,
    );
    await queryRunner.query(`DROP TABLE \`user_blocks\``);
  }
}
