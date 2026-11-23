// 지운 계정의 같은 로그인 수단 계정이 다시 가입하지 못하게 막는 signup_blocks 표. 구글 고유 번호는 해시로만 둔다
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// deleted는 관리자가 지운 계정(1년), suspended는 정지 중에 스스로 탈퇴한 계정(정지가 끝날 때까지)이다
export type SignupBlockCause = 'deleted' | 'suspended';

@Entity('signup_blocks')
export class SignupBlock {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 「로그인 수단:계정 번호」(예: google:<sub>)의 SHA-256(16진수)
  @Index()
  @Column({
    name: 'subject_hash',
    type: 'char',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  subjectHash!: string;

  // 이때부터 다시 가입할 수 있다. 지나면 한 시간마다 도는 정리가 지운다
  @Index()
  @Column({ name: 'blocked_until', type: 'datetime', precision: 3 })
  blockedUntil!: Date;

  @Column({
    type: 'varchar',
    length: 16,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  cause!: SignupBlockCause;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
