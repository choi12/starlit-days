// 회원이 다른 회원의 닉네임이나 방명록 글을 신고한 것과 관리자가 처리한 결과를 담는 reports 표.
// 신고한 사람이나 신고당한 사람이 탈퇴해도 줄과 사본은 남고, 신고당한 사람이 탈퇴한 지 1년이 지나면 지운다
import { GUESTBOOK_MAX_LENGTH, type ReportReason } from '@starlit-days/shared';
import { NAME_MAX_LENGTH } from '@starlit-days/pixel-art';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { GuestbookEntry } from '../guestbook/guestbook-entry.entity.js';
import { User } from '../users/user.entity.js';

// 신고한 자리. room(이웃 방 주인, 건물 칸이나 방 열쇠로 연 방)과 cheer(소식의 응원한 이웃)는 닉네임 신고, guestbook은 방명록 글 신고다
export type ReportSource = 'room' | 'guestbook' | 'cheer';

// 처리할 신고 목록(closed_at이 빈 줄을 번호 순으로)과 처리한 신고 목록, 신고한 사람의 요청 제한 세기에 맞춘 색인이다
@Entity('reports')
@Index(['closedAt', 'id'])
@Index(['reporterId', 'createdAt'])
export class Report {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 탈퇴하면 비고 신고는 남는다
  @Column({ name: 'reporter_id', type: 'int', unsigned: true, nullable: true })
  reporterId!: number | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reporter_id' })
  reporter?: Relation<User>;

  // 탈퇴하면 비고 신고와 사본은 남는다
  @Index()
  @Column({ name: 'reported_id', type: 'int', unsigned: true, nullable: true })
  reportedId!: number | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reported_id' })
  reported?: Relation<User>;

  @Column({
    type: 'varchar',
    length: 16,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  source!: ReportSource;

  // shared REPORT_REASONS 가운데 하나
  @Column({
    type: 'varchar',
    length: 32,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  reason!: ReportReason;

  // 신고할 때 신고당한 회원의 닉네임. 닉네임이 없던 회원이면 null이다
  @Column({ type: 'varchar', length: NAME_MAX_LENGTH, nullable: true })
  nickname!: string | null;

  // 신고할 때의 방명록 글. 글 신고에만 있다
  @Column({ type: 'varchar', length: GUESTBOOK_MAX_LENGTH, nullable: true })
  body!: string | null;

  // 신고한 방명록 글. 30일이 지나거나 방 주인·쓴 사람이 탈퇴해 글 줄이 사라지면 빈다
  @Column({
    name: 'guestbook_entry_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  guestbookEntryId!: number | null;

  @ManyToOne(() => GuestbookEntry, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'guestbook_entry_id' })
  guestbookEntry?: Relation<GuestbookEntry>;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 관리자가 처리한 때. 비어 있으면 처리할 신고다
  @Column({ name: 'closed_at', type: 'datetime', precision: 3, nullable: true })
  closedAt!: Date | null;

  // 처리한 관리자 이름(접속기록처럼 그때의 이름을 남긴다)
  @Column({ name: 'closed_by', type: 'varchar', length: 64, nullable: true })
  closedBy!: string | null;

  // 처리하며 방명록 글을 지웠는지
  @Column({ name: 'removed_body', type: 'boolean', default: false })
  removedBody!: boolean;

  // 처리하며 신고당한 회원의 닉네임을 지웠는지
  @Column({ name: 'removed_nickname', type: 'boolean', default: false })
  removedNickname!: boolean;

  // 신고당한 회원이 탈퇴하거나 지워지면 그때 + 1년. 지나면 로그인할 때 지운다.
  // 신고한 사람만 탈퇴하면 그대로 비어 있다(신고당한 회원이 남아 있는 동안은 판단 근거다)
  @Index()
  @Column({
    name: 'purge_after',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  purgeAfter!: Date | null;
}
