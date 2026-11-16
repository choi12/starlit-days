// 회원의 할 일 표와 끝낸 기록 표(회원을 지우면 할 일이, 할 일을 지우면 기록이 같이 지워진다)를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTodos1794787530544 implements MigrationInterface {
  name = 'CreateTodos1794787530544';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`todos\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`user_id\` int UNSIGNED NOT NULL, \`title\` varchar(100) NOT NULL, \`date\` date NOT NULL, \`weekdays\` tinyint UNSIGNED NULL, \`created_at\` datetime(3) NOT NULL, \`updated_at\` datetime(3) NOT NULL, \`deleted_at\` datetime(3) NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`todo_completions\` (\`todo_id\` int UNSIGNED NOT NULL, \`date\` date NOT NULL, \`completed_at\` datetime(3) NOT NULL, PRIMARY KEY (\`todo_id\`, \`date\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`todos\` ADD CONSTRAINT \`FK_53511787e1f412d746c4bf223ff\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`todo_completions\` ADD CONSTRAINT \`FK_f82715fb364cdb410b29cc179b1\` FOREIGN KEY (\`todo_id\`) REFERENCES \`todos\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`todo_completions\` DROP FOREIGN KEY \`FK_f82715fb364cdb410b29cc179b1\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`todos\` DROP FOREIGN KEY \`FK_53511787e1f412d746c4bf223ff\``,
    );
    await queryRunner.query(`DROP TABLE \`todo_completions\``);
    await queryRunner.query(`DROP TABLE \`todos\``);
  }
}
