// 회원이 이웃 방을 구경하고 응원한 것을 방 주인의 하루마다 한 줄로 담는 room_visits 표.
// 방 주인이나 방문자가 탈퇴하거나, 소식 목록에 보이는 날(30일)이 지나면 그 줄이 지워진다
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

// 한 방문자가 한 방에 하루 한 줄이라 같은 날 다시 와도 방문 수가 늘지 않고, 응원도 하루 한 번이다
@Entity('room_visits')
@Index(['ownerId', 'day', 'visitorId'], { unique: true })
export class RoomVisit {
  // 소식의 응원한 이웃을 회원 번호 없이 가리킨다(차단할 때)
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  @Column({ name: 'owner_id', type: 'int', unsigned: true })
  ownerId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User;

  // 방 주인의 하루(YYYY-MM-DD). 주인이 하루 시각을 아직 고르지 않았으면 방문자의 하루다.
  // 소식 목록에서 지난 날의 줄을 지울 때 이 칸으로 찾는다
  @Index()
  @Column({ type: 'date', utc: true })
  day!: string;

  @Column({ name: 'visitor_id', type: 'int', unsigned: true })
  visitorId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'visitor_id' })
  visitor?: User;

  // 그날 처음 온 때
  @Column({ name: 'visited_at', type: 'datetime', precision: 3 })
  visitedAt!: Date;

  // 그날 응원한 때. 응원하지 않았으면 null이다
  @Column({
    name: 'cheered_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  cheeredAt!: Date | null;
}
