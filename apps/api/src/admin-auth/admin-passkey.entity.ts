// 관리자가 등록한 패스키(공개 키)를 담는 admin_passkeys 표
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Admin } from './admin.entity.js';

@Entity('admin_passkeys')
export class AdminPasskey {
  // 인증기가 정한 자격 증명 ID(base64url). 최대 1023바이트라 1364자까지 오고, 대소문자를 가린다
  @PrimaryColumn({
    type: 'varchar',
    length: 1364,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  id!: string;

  @Column({ name: 'admin_id', type: 'int', unsigned: true })
  adminId!: number;

  @ManyToOne(() => Admin, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'admin_id' })
  admin?: Admin;

  // COSE 형식 공개 키. 서버에는 공개 키만 남아 DB가 새도 로그인에 쓸 값이 없다
  @Column({ name: 'public_key', type: 'blob' })
  publicKey!: Buffer;

  // 서명 횟수(32비트). 동기화되는 패스키는 늘 0이다
  @Column({ type: 'int', unsigned: true })
  counter!: number;

  // 브라우저가 인증기를 찾을 때 쓰는 연결 방식(internal, hybrid 등)
  @Column({ type: 'json' })
  transports!: string[];

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({
    name: 'last_used_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  lastUsedAt!: Date | null;
}
