// 이웃 후보(마을마다 최근에 가입했거나 할 일을 끝낸 회원)를 회원 전체를 읽지 않고 고르는 users 색인 둘을 더하는 마이그레이션.
// 관리자 회원 목록이 쓰는 마을 색인은 외래 키용으로 저절로 생긴 색인 대신 이름을 붙여 둔다
import { MigrationInterface, QueryRunner } from 'typeorm';

const VILLAGE_FK_INDEX = 'FK_baa36455294e140e8e4babd8e42';

export class AddUserActivityIndexes1795443954427 implements MigrationInterface {
  name = 'AddUserActivityIndexes1795443954427';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 마을로 시작하는 색인이 생기면 MySQL이 외래 키용으로 저절로 만든 같은 칸의 색인을 말없이 지운다
    await queryRunner.query(
      `CREATE INDEX \`IDX_baa36455294e140e8e4babd8e4\` ON \`users\` (\`village_id\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_users_village_completed\` ON \`users\` (\`village_id\`, \`last_completed_at\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_users_village_created\` ON \`users\` (\`village_id\`, \`created_at\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // 외래 키가 쓸 색인이 없으면 마지막 마을 색인을 지울 수 없어서, 외래 키용 색인이 지워졌으면 원래 이름(제약 이름)으로
    // 먼저 되살린다. 한 번 되살린 색인은 MySQL이 다시 지우지 않아, 되돌렸다 다시 올린 DB에는 남아 있다
    const [{ count }] = await queryRunner.query(
      'SELECT COUNT(*) AS `count` FROM `information_schema`.`statistics` ' +
        "WHERE `table_schema` = DATABASE() AND `table_name` = 'users' AND `index_name` = ?",
      [VILLAGE_FK_INDEX],
    );
    if (Number(count) === 0) {
      await queryRunner.query(
        `CREATE INDEX \`${VILLAGE_FK_INDEX}\` ON \`users\` (\`village_id\`)`,
      );
    }
    await queryRunner.query(
      `DROP INDEX \`IDX_users_village_created\` ON \`users\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_users_village_completed\` ON \`users\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_baa36455294e140e8e4babd8e4\` ON \`users\``,
    );
  }
}
