// 웹 체험판의 체험 마을 표(demo_villages)와 회원의 마을(users.village_id, 마을을 지우면 회원도 같이 지워진다)을 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDemoVillages1795028262401 implements MigrationInterface {
  name = 'AddDemoVillages1795028262401';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`demo_villages\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`created_at\` datetime(3) NOT NULL, INDEX \`IDX_4abf45a0322271b1ef32aa2656\` (\`created_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`village_id\` int UNSIGNED NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD CONSTRAINT \`FK_baa36455294e140e8e4babd8e42\` FOREIGN KEY (\`village_id\`) REFERENCES \`demo_villages\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP FOREIGN KEY \`FK_baa36455294e140e8e4babd8e42\``,
    );
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`village_id\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_4abf45a0322271b1ef32aa2656\` ON \`demo_villages\``,
    );
    await queryRunner.query(`DROP TABLE \`demo_villages\``);
  }
}
