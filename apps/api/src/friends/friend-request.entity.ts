// 회원이 다른 회원에게 보낸 친구 신청을 한 쌍·한 방향에 한 줄로 담는 friend_requests 표. 어느 한쪽이 탈퇴하면 그 줄이 지워진다
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

// 받은 사람에게는 거절·취소하지 않은 줄이, 신청한 사람에게는 취소하지 않은 줄(거절한 줄 포함, 「신청했어요」)이 보인다.
// 거절·취소해도 줄을 남겨 거절을 기억하고 24시간 신청 수에 센다. 차단하면 그 쌍의 살아 있는 줄을 취소하고,
// 친구가 되면 그 쌍의 줄을 양방향 모두 지운다. 거절되지 않고 취소된 줄은 신청한 지 24시간이 지나면(24시간 신청 수에 더 세지 않게 되면) 한 시간마다 도는 정리가 지운다
@Entity('friend_requests')
@Index(['requesterId', 'recipientId'], { unique: true })
export class FriendRequest {
  // 받은·보낸 신청 목록에서 수락·거절·취소할 때 가리킨다
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  @Column({ name: 'requester_id', type: 'int', unsigned: true })
  requesterId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requester_id' })
  requester?: User;

  @Index()
  @Column({ name: 'recipient_id', type: 'int', unsigned: true })
  recipientId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_id' })
  recipient?: User;

  // 신청한 때. 취소한 뒤 다시 보내면 그때로 바뀐다
  @Column({ name: 'requested_at', type: 'datetime', precision: 3 })
  requestedAt!: Date;

  // 받은 사람이 거절한 때. 다시 보내도 지워지지 않아 받은 사람에게는 계속 보이지 않는다
  @Column({
    name: 'rejected_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  rejectedAt!: Date | null;

  // 신청한 사람이 취소하거나 어느 한쪽이 차단한 때. 다시 보내면 비운다
  @Column({
    name: 'canceled_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  canceledAt!: Date | null;
}
