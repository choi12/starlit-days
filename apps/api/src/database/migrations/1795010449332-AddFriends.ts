// 서로 수락하는 친구를 담는 friend_requests·friendships 표와 회원이 친구 화면을 본 시각 칸을 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFriends1795010449332 implements MigrationInterface {
  name = 'AddFriends1795010449332';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`friend_requests\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`requester_id\` int UNSIGNED NOT NULL, \`recipient_id\` int UNSIGNED NOT NULL, \`requested_at\` datetime(3) NOT NULL, \`rejected_at\` datetime(3) NULL, \`canceled_at\` datetime(3) NULL, INDEX \`IDX_67ede80121abbc1e6eb2c39228\` (\`recipient_id\`), UNIQUE INDEX \`IDX_517b36e3063ecdea6d501a9a50\` (\`requester_id\`, \`recipient_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`friendships\` (\`user_id\` int UNSIGNED NOT NULL, \`friend_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(3) NOT NULL, \`accepted\` tinyint NOT NULL, INDEX \`IDX_972c6bdd4bc18dda48b8aa4714\` (\`friend_id\`), PRIMARY KEY (\`user_id\`, \`friend_id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`friends_seen_at\` datetime(3) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`friend_requests\` ADD CONSTRAINT \`FK_9a4e62994c6be786cd48cc52555\` FOREIGN KEY (\`requester_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`friend_requests\` ADD CONSTRAINT \`FK_67ede80121abbc1e6eb2c392288\` FOREIGN KEY (\`recipient_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`friendships\` ADD CONSTRAINT \`FK_c73eec6c7e7d5d1f2b3ce8b9002\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`friendships\` ADD CONSTRAINT \`FK_972c6bdd4bc18dda48b8aa4714c\` FOREIGN KEY (\`friend_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`friendships\` DROP FOREIGN KEY \`FK_972c6bdd4bc18dda48b8aa4714c\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`friendships\` DROP FOREIGN KEY \`FK_c73eec6c7e7d5d1f2b3ce8b9002\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`friend_requests\` DROP FOREIGN KEY \`FK_67ede80121abbc1e6eb2c392288\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`friend_requests\` DROP FOREIGN KEY \`FK_9a4e62994c6be786cd48cc52555\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`friends_seen_at\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_972c6bdd4bc18dda48b8aa4714\` ON \`friendships\``,
    );
    await queryRunner.query(`DROP TABLE \`friendships\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_517b36e3063ecdea6d501a9a50\` ON \`friend_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_67ede80121abbc1e6eb2c39228\` ON \`friend_requests\``,
    );
    await queryRunner.query(`DROP TABLE \`friend_requests\``);
  }
}
