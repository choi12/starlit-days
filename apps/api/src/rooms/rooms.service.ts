// 회원의 방에 보일 것(지금은 유리병에 든 별 수)을 할 일의 끝낸 기록에서 센다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TodoCompletion } from '../todos/todo-completion.entity.js';

// stars는 지금까지 끝낸 기록 수다. 병 하나에 드는 별 수는 그림에 묶여 있어 앱이 병으로 나눈다
export type Room = {
  stars: number;
};

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(TodoCompletion)
    private readonly completions: Repository<TodoCompletion>,
  ) {}

  // 지운 할 일의 기록도 센다(모은 별이 할 일을 지워도 사라지지 않는다)
  async room(userId: number): Promise<Room> {
    const row = await this.completions
      .createQueryBuilder('completion')
      .innerJoin('completion.todo', 'todo')
      .select('COUNT(*)', 'stars')
      .where('todo.userId = :userId', { userId })
      // MySQL 드라이버는 COUNT 결과(BIGINT)를 글자로 준다
      .getRawOne<{ stars: string }>();
    return { stars: Number(row?.stars ?? 0) };
  }
}
