// 서로 수락한 친구 사이를 한 쌍에 두 줄(회원 → 친구, 친구 → 회원)로 담는 friendships 표. 어느 한쪽이 탈퇴하면 두 줄이 지워진다
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

// 두 줄이라 친구 목록·친구 수·건물에서 친구 빼기가 한 방향 조건으로 끝난다
@Entity('friendships')
export class Friendship {
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Index()
  @PrimaryColumn({ name: 'friend_id', type: 'int', unsigned: true })
  friendId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'friend_id' })
  friend?: User;

  // 친구가 된 때
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 이 회원이 보낸 신청을 친구가 받아 줘서 생긴 줄인지. 켜진 줄은 이 회원의 새 친구 소식이다(내가 받아 준 친구는 소식이 아니다)
  @Column({ type: 'boolean' })
  accepted!: boolean;
}
