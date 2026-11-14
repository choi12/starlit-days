// 로그인 옵션을 준 브라우저의 챌린지를 확인 전까지 담는 admin_login_challenges 표
import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('admin_login_challenges')
export class AdminLoginChallenge {
  // 그 브라우저의 쿠키에 준 토큰의 SHA-256(16진수)
  @PrimaryColumn({
    name: 'token_hash',
    type: 'char',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  tokenHash!: string;

  @Column({
    type: 'varchar',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  challenge!: string;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3 })
  expiresAt!: Date;
}
