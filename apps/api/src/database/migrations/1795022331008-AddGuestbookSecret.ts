// 방명록 글에 친구 비밀글인지(secret)를 더하는 마이그레이션. 있는 글은 보통 글로 둔다
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGuestbookSecret1795022331008 implements MigrationInterface {
  name = 'AddGuestbookSecret1795022331008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`guestbook_entries\` ADD \`secret\` tinyint NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`guestbook_entries\` DROP COLUMN \`secret\``,
    );
  }
}
