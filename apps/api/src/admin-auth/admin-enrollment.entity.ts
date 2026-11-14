// 서버 명령으로 만든 일회용 패스키 등록 링크를 담는 admin_enrollments 표
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Admin } from './admin.entity.js';

@Entity('admin_enrollments')
export class AdminEnrollment {
  // 링크에 넣은 토큰의 SHA-256(16진수)
  @PrimaryColumn({
    name: 'token_hash',
    type: 'char',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  tokenHash!: string;

  @Column({ name: 'admin_id', type: 'int', unsigned: true })
  adminId!: number;

  @ManyToOne(() => Admin, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'admin_id' })
  admin?: Admin;

  // 잃은 패스키를 바꾸는 링크면, 등록할 때 그 관리자의 다른 패스키와 세션을 모두 지운다
  @Column({ name: 'replace_passkeys', type: 'boolean' })
  replacePasskeys!: boolean;

  // 등록 화면이 옵션을 받을 때 정한 챌린지. 옵션을 다시 받으면 바뀐다
  @Column({
    type: 'varchar',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
    nullable: true,
  })
  challenge!: string | null;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3 })
  expiresAt!: Date;
}
