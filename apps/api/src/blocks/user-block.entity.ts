// 회원이 다른 회원을 차단한 것을 한 방향에 한 줄로 담는 user_blocks 표. 어느 한쪽이 탈퇴하면 그 줄이 지워진다
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

// 같은 회원을 두 번 차단하지 않는다. 차단 효과는 어느 방향이든 줄이 있으면 생겨서 (차단한 사람, 차단당한 사람)으로 양쪽을 찾는다
@Entity('user_blocks')
@Index(['blockerId', 'blockedId'], { unique: true })
export class UserBlock {
  // 차단 목록에서 풀 때 가리킨다
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  @Column({ name: 'blocker_id', type: 'int', unsigned: true })
  blockerId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocker_id' })
  blocker?: User;

  @Index()
  @Column({ name: 'blocked_id', type: 'int', unsigned: true })
  blockedId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocked_id' })
  blocked?: User;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
