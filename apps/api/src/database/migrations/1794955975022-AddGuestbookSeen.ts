// 회원이 내 방명록에서 마지막으로 본 글의 쓴 시각 칸을 더하는 마이그레이션
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGuestbookSeen1794955975022 implements MigrationInterface {
  name = 'AddGuestbookSeen1794955975022';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`guestbook_seen_at\` datetime(3) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`guestbook_seen_at\``,
    );
  }
}
