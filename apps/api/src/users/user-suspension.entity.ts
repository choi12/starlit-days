// 관리자가 회원을 정지한 기록을 담는 user_suspensions 표. 회원이 탈퇴해도 줄은 남고 탈퇴 1년 뒤 지운다
import type { ReportReason } from '@starlit-days/shared';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { User } from './user.entity.js';

// 세션 검사가 회원의 정지 중인 줄(풀지 않았고 끝나는 때가 지금보다 뒤)을 찾는 색인이다
@Entity('user_suspensions')
@Index(['userId', 'endsAt'])
export class UserSuspension {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 탈퇴하면 비고 기록은 남는다
  @Column({ name: 'user_id', type: 'int', unsigned: true, nullable: true })
  userId!: number | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  // shared REPORT_REASONS 가운데 하나(어긴 이용 규칙 금지 행동). 정지 화면에 보인다
  @Column({
    type: 'varchar',
    length: 32,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  reason!: ReportReason;

  @Column({ name: 'starts_at', type: 'datetime', precision: 3 })
  startsAt!: Date;

  // 이때가 되면 저절로 끝난다
  @Column({ name: 'ends_at', type: 'datetime', precision: 3 })
  endsAt!: Date;

  // 정지한 관리자 이름(접속기록처럼 그때의 이름을 남긴다)
  @Column({ name: 'created_by', type: 'varchar', length: 64 })
  createdBy!: string;

  // 관리자가 일찍 푼 때. 비어 있으면 풀지 않았다
  @Column({ name: 'lifted_at', type: 'datetime', precision: 3, nullable: true })
  liftedAt!: Date | null;

  @Column({ name: 'lifted_by', type: 'varchar', length: 64, nullable: true })
  liftedBy!: string | null;

  // 회원이 탈퇴하거나 지워지면 그때 + 1년. 지나면 한 시간마다 도는 정리가 지운다. 비어 있으면 회원이 남아 있다
  @Index()
  @Column({
    name: 'purge_after',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  purgeAfter!: Date | null;
}
