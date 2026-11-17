// 회원이 이웃 방에 남긴 방명록 글을 담는 guestbook_entries 표를 만드는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGuestbook1794947690731 implements MigrationInterface {
  name = 'AddGuestbook1794947690731';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`guestbook_entries\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`owner_id\` int UNSIGNED NOT NULL, \`writer_id\` int UNSIGNED NOT NULL, \`day\` date NOT NULL, \`body\` varchar(50) NULL, \`created_at\` datetime(3) NOT NULL, INDEX \`IDX_36599808ede3aa4fc5ceeda429\` (\`day\`), INDEX \`IDX_c0ffcef4742c38c70ba4142b5e\` (\`writer_id\`, \`created_at\`), INDEX \`IDX_8938ce8c792943d83734f2bf9a\` (\`owner_id\`, \`day\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`guestbook_entries\` ADD CONSTRAINT \`FK_236ac6861f19ffee8fd257729f4\` FOREIGN KEY (\`owner_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`guestbook_entries\` ADD CONSTRAINT \`FK_d69604a14a73e96cf0dfb590503\` FOREIGN KEY (\`writer_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`guestbook_entries\` DROP FOREIGN KEY \`FK_d69604a14a73e96cf0dfb590503\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`guestbook_entries\` DROP FOREIGN KEY \`FK_236ac6861f19ffee8fd257729f4\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_8938ce8c792943d83734f2bf9a\` ON \`guestbook_entries\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_c0ffcef4742c38c70ba4142b5e\` ON \`guestbook_entries\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_36599808ede3aa4fc5ceeda429\` ON \`guestbook_entries\``,
    );
    await queryRunner.query(`DROP TABLE \`guestbook_entries\``);
  }
}
