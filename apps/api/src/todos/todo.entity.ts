// 회원의 할 일 한 건을 담는 todos 표. 지워도 행은 남기고(탈퇴하면 같이 지워진다) 지운 때만 적는다
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';
import { TodoCompletion } from './todo-completion.entity.js';

// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다
@Entity('todos')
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
