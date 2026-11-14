// 로그인한 관리자의 세션을 담는 admin_sessions 표
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Admin } from './admin.entity.js';

@Entity('admin_sessions')
export class AdminSession {
  // 쿠키에 준 토큰의 SHA-256(16진수). DB가 새도 이 값으로는 세션을 쓸 수 없다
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

  // 전체 시간 제한의 기준
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 쉬는 시간 제한의 기준
  @Column({ name: 'last_seen_at', type: 'datetime', precision: 3 })
  lastSeenAt!: Date;
}
