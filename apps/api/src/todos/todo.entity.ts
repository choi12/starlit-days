// 회원의 할 일 한 건을 담는 todos 표. 지워도 행은 남기고(탈퇴하면 같이 지워진다) 지운 때만 적는다
import type { RoomItemKind } from '@starlit-days/pixel-art';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';
import { TodoCompletion } from './todo-completion.entity.js';

// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다.
// 방의 한 칸에는 물건 하나만 놓인다(MySQL 고유 인덱스는 빈 칸 번호를 여럿 허용한다)
@Entity('todos')
@Index(['userId', 'itemKind', 'itemSlot'], { unique: true })
export class Todo {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  // 앞뒤 공백을 뗀 1~100자. 글자 수는 코드 포인트로 센다(varchar 글자 수와 같다)
  @Column({ type: 'varchar', length: 100 })
  title!: string;

  // 한 번짜리는 그날, 반복은 시작한 날(YYYY-MM-DD). 회원의 하루(시간대·하루 시각)로 센 날짜다.
  // mysql2가 DATE를 UTC 자정의 Date로 주므로 utc로 읽어야 서버 시간대와 상관없이 같은 날짜가 된다
  @Column({ type: 'date', utc: true })
  date!: string;

  // 반복 요일 비트(월요일 1, 화요일 2, … 일요일 64). 비어 있으면 한 번짜리다. 만든 뒤 종류는 바꾸지 않는다
  @Column({ type: 'tinyint', unsigned: true, nullable: true })
  weekdays!: number | null;

  // 반복 할 일로 키우는 물건 종류(그림 패키지의 이름). 한 번짜리와 물건을 고르기 전에 만든 반복 할 일은 비어 있다.
  // 자란 날(그날 체크) 없이 지운 할 일과 회원이 버린 물건도 비운다
  @Column({
    name: 'item_kind',
    type: 'varchar',
    length: 20,
    charset: 'ascii',
    collation: 'ascii_bin',
    nullable: true,
  })
  itemKind!: RoomItemKind | null;

  // 물건이 놓인 방의 칸(그 종류 칸의 0부터 센 번호). 비어 있으면 방에 놓이지 않았다.
  // 자란 날이 있으면 할 일을 지워도 물건은 그 칸에 남는다
  @Column({
    name: 'item_slot',
    type: 'tinyint',
    unsigned: true,
    nullable: true,
  })
  itemSlot!: number | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 제목·날짜·요일을 마지막으로 바꾼 때
  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;

  // 회원이 지운 때. 지운 할 일은 회원에게 보이지 않지만 끝낸 기록과 함께 탈퇴할 때까지 둔다
  @Column({
    name: 'deleted_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  deletedAt!: Date | null;

  @OneToMany(() => TodoCompletion, (completion) => completion.todo)
  completions?: TodoCompletion[];
}
