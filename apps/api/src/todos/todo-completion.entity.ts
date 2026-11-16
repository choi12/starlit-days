// 할 일을 어느 날 끝냈는지 담는 todo_completions 표. 체크를 취소하면 그 행을 지운다
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Todo } from './todo.entity.js';

@Entity('todo_completions')
export class TodoCompletion {
  @PrimaryColumn({ name: 'todo_id', type: 'int', unsigned: true })
  todoId!: number;

  // 끝낸 날(YYYY-MM-DD, 회원의 하루). 한 번짜리는 할 일의 날짜와 같다
  @PrimaryColumn({ type: 'date', utc: true })
  date!: string;

  @ManyToOne(() => Todo, (todo) => todo.completions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'todo_id' })
  todo?: Todo;

  // 체크한 때
  @Column({ name: 'completed_at', type: 'datetime', precision: 3 })
  completedAt!: Date;
}
