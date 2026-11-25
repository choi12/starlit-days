// 이웃 방에 남긴 방명록 글 한 줄을 담는 guestbook_entries 표.
// 방 주인이나 쓴 사람이 탈퇴하거나, 소식 목록에 보이는 날(30일)이 지나면 그 줄이 지워진다
import { GUESTBOOK_MAX_LENGTH } from '@starlit-days/shared';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

// 방 주인의 글 목록·소식(owner_id, day), 쓴 사람의 요청 제한 세기(writer_id, created_at), 지난 줄 지우기(day)에 맞춘 인덱스다
@Entity('guestbook_entries')
@Index(['ownerId', 'day'])
@Index(['writerId', 'createdAt'])
export class GuestbookEntry {
  // 늦게 쓴 글일수록 크다. 목록을 나눠 받는 기준이다
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  @Column({ name: 'owner_id', type: 'int', unsigned: true })
  ownerId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User;

  @Column({ name: 'writer_id', type: 'int', unsigned: true })
  writerId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'writer_id' })
  writer?: User;

  // 방 주인의 하루(YYYY-MM-DD). 주인이 하루 시각을 아직 고르지 않았으면 쓴 사람의 하루다(방문 기록과 같다)
  @Index()
  @Column({ type: 'date', utc: true })
  day!: string;

  // shared normalizeGuestbookText로 맞춘 한 줄(1~50자, 코드 포인트로 센다). 쓴 사람이나 주인이 지우면 null이다.
  // 지운 줄은 요청 제한을 세려고 30일 지우기 때까지 남긴다(지운 만큼 다시 쓰지 못하게)
  @Column({ type: 'varchar', length: GUESTBOOK_MAX_LENGTH, nullable: true })
  body!: string | null;

  // 친구가 남긴 비밀글인지. 비밀글의 글은 방 주인과 쓴 사람만 보고, 다른 사람에게는 쓴 사람과 비밀글 자리만 보인다.
  // 친구를 끊어도 그대로 비밀이다
  @Column({ type: 'boolean', default: false })
  secret!: boolean;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
