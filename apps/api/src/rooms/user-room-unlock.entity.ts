// 회원이 모은 별로 산 방 꾸미기 아이템을 담는 user_room_unlocks 표. 값이 0인 기본 아이템은 사지 않아도 가진 것이라 줄이 없다
import type { RoomStylePart } from '@starlit-days/pixel-art';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '../users/user.entity.js';

// 값은 그림 패키지의 부분·아이템 이름이다. 사기 전에 roomStylePrice로 검사한다
const name = {
  type: 'varchar',
  length: 20,
  charset: 'ascii',
  collation: 'ascii_bin',
} as const;

@Entity('user_room_unlocks')
export class UserRoomUnlock {
  // 회원마다 같은 아이템은 한 번만 산다
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @PrimaryColumn(name)
  part!: RoomStylePart;

  @PrimaryColumn(name)
  name!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  // 산 때 치른 별 수. 아이템 값이 바뀌어도 쓴 별은 그대로다
  @Column({ type: 'smallint', unsigned: true })
  price!: number;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
