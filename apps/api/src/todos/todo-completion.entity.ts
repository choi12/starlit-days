// 할 일을 어느 날 끝냈는지 담는 todo_completions 표. 체크를 취소하면 그 행을 지운다
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Todo } from './todo.entity.js';

@Entity('todo_completions')
export class TodoCompletion {
  @PrimaryColumn({ name: 'todo_id', type: 'int', unsigned: true })
  todoId!: number;

  // 끝낸 날(YYYY-MM-DD, 회원의 하루). 한 번짜리는 할 일의 날짜와 같다
  @PrimaryColumn({ type: 'date', utc: true })
  date!: string;

  // todo.entity와 서로 가져와서, 타입을 Relation으로 감싸 데코레이터 메타데이터가 Todo를 바로 읽지 않게 한다.
  // 감싸지 않으면 마이그레이션 명령이 엔티티 파일을 읽는 순서에 따라 「Cannot access 'Todo' before initialization」로 가끔 실패했다
  @ManyToOne(() => Todo, (todo) => todo.completions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'todo_id' })
  todo?: Relation<Todo>;

  // 체크한 때
  @Column({ name: 'completed_at', type: 'datetime', precision: 3 })
  completedAt!: Date;

  // 체크한 때의 회원의 오늘이 끝낸 날(date)과 같았는지(그날 체크). 별과 물건 자라기는 그날 체크로만 받는다.
  // 체크할 때 정하고, 뒤에 시간대·하루 시각을 바꿔도 그대로다. 넣는 곳마다 정하게 기본값을 두지 않는다
  @Column({ name: 'same_day', type: 'boolean' })
  sameDay!: boolean;
}
