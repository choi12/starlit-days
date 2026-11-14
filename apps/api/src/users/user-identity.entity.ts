// 회원의 로그인 수단(구글 계정 등)을 담는 user_identities 표
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

// 애플 로그인은 iOS 출시 준비 때 더한다
export type IdentityProvider = 'google';

@Entity('user_identities')
export class UserIdentity {
  // 수단과 그 수단의 계정 번호가 함께 기본 키라, 한 구글 계정은 회원 한 명에게만 묶인다
  @PrimaryColumn({
    type: 'varchar',
    length: 20,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  provider!: IdentityProvider;

  // 구글 ID 토큰의 sub. 구글은 255자 이하의 ASCII이고 바뀌지 않는다고 한다
  @PrimaryColumn({
    type: 'varchar',
    length: 255,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  subject!: string;

  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
