// 앱에 로그인한 회원의 세션을 담는 user_sessions 표
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from './user.entity.js';

@Entity('user_sessions')
export class UserSession {
  // 앱에 준 토큰의 SHA-256(16진수). DB가 새도 이 값으로는 세션을 쓸 수 없다
  @PrimaryColumn({
    name: 'token_hash',
    type: 'char',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  tokenHash!: string;

  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  // 전체 시간 제한(30일)의 기준. 끝난 세션을 지울 때 이 값으로 찾는다
  @Index()
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
