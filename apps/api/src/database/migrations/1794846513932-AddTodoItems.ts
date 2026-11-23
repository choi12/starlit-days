// 할 일에 키우는 물건 종류와 방에 놓인 칸을 더하는 마이그레이션(한 칸에 물건 하나만 놓이게 고유 색인을 건다)
import { MigrationInterface, QueryRunner } from 'typeorm';

const USER_FK_INDEX = 'FK_53511787e1f412d746c4bf223ff';

export class AddTodoItems1794846513932 implements MigrationInterface {
  name = 'AddTodoItems1794846513932';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`todos\` ADD \`item_kind\` varchar(20) CHARACTER SET "ascii" COLLATE "ascii_bin" NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`todos\` ADD \`item_slot\` tinyint UNSIGNED NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`IDX_7ee0ad4775eb113d052b547e51\` ON \`todos\` (\`user_id\`, \`item_kind\`, \`item_slot\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // 고유 색인이 user_id로 시작해서 MySQL이 외래 키용으로 저절로 만든 색인을 지웠다. 외래 키가 쓸 색인이 없으면
    // 고유 색인을 지울 수 없으니, 외래 키용 색인이 지워졌으면 원래 이름(제약 이름)으로 먼저 되살린다.
    // 한 번 되살린 색인은 MySQL이 다시 지우지 않아, 되돌렸다 다시 올린 DB에는 남아 있다
    const [{ count }] = await queryRunner.query(
      'SELECT COUNT(*) AS `count` FROM `information_schema`.`statistics` ' +
        "WHERE `table_schema` = DATABASE() AND `table_name` = 'todos' AND `index_name` = ?",
      [USER_FK_INDEX],
    );
    if (Number(count) === 0) {
      await queryRunner.query(
        `CREATE INDEX \`${USER_FK_INDEX}\` ON \`todos\` (\`user_id\`)`,
      );
    }
    await queryRunner.query(
      `DROP INDEX \`IDX_7ee0ad4775eb113d052b547e51\` ON \`todos\``,
    );
    await queryRunner.query(`ALTER TABLE \`todos\` DROP COLUMN \`item_slot\``);
    await queryRunner.query(`ALTER TABLE \`todos\` DROP COLUMN \`item_kind\``);
  }
}
