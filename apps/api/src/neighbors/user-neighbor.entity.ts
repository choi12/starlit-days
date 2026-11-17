// 회원마다 「이웃」 탭 건물에 사는 이웃을 칸 자리와 함께 담는 user_neighbors 표.
// 회원이나 이웃이 탈퇴하면 그 줄이 지워지고, 빈 칸은 회원이 다음에 볼 때 채운다
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

// 한 건물에 같은 이웃이 두 칸에 들어가지 않는다
@Entity('user_neighbors')
@Index(['userId', 'neighborId'], { unique: true })
export class UserNeighbor {
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  // 이웃 칸 번호(0부터 BUILDING_NEIGHBORS - 1). 어느 창문인지는 그림이 정한다
  @PrimaryColumn({ type: 'tinyint', unsigned: true })
  slot!: number;

  @Column({ name: 'neighbor_id', type: 'int', unsigned: true })
  neighborId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'neighbor_id' })
  neighbor?: User;

  // 이 이웃이 이 칸에 들어온 때
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
