// 회원마다 「이웃」 탭 건물의 이웃을 칸 자리와 함께 담는 표(회원이나 이웃을 지우면 같이 지워진다)와,
// 이웃 후보를 가리는 회원의 마지막으로 끝낸 시각 칸(있던 끝낸 기록으로 채운다)을 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNeighbors1794919030645 implements MigrationInterface {
  name = 'AddNeighbors1794919030645';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`user_neighbors\` (\`user_id\` int UNSIGNED NOT NULL, \`slot\` tinyint UNSIGNED NOT NULL, \`neighbor_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, UNIQUE INDEX \`IDX_aaec98a0ee2ac01cda474f8493\` (\`user_id\`, \`neighbor_id\`), PRIMARY KEY (\`user_id\`, \`slot\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`last_completed_at\` datetime(3) NULL`,
    );
    await queryRunner.query(
      `UPDATE \`users\` SET \`last_completed_at\` = (SELECT MAX(\`completion\`.\`completed_at\`) FROM \`todo_completions\` \`completion\` INNER JOIN \`todos\` \`todo\` ON \`todo\`.\`id\` = \`completion\`.\`todo_id\` WHERE \`todo\`.\`user_id\` = \`users\`.\`id\`)`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_neighbors\` ADD CONSTRAINT \`FK_eb9d853b7b2edccaf17fd24df80\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_neighbors\` ADD CONSTRAINT \`FK_2318c5569e2861bc43a96d975a4\` FOREIGN KEY (\`neighbor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_neighbors\` DROP FOREIGN KEY \`FK_2318c5569e2861bc43a96d975a4\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_neighbors\` DROP FOREIGN KEY \`FK_eb9d853b7b2edccaf17fd24df80\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`last_completed_at\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_aaec98a0ee2ac01cda474f8493\` ON \`user_neighbors\``,
    );
    await queryRunner.query(`DROP TABLE \`user_neighbors\``);
  }
}
