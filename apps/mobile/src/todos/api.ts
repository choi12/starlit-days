// 할 일 api(날짜별 목록, 만들기·고치기·지우기, 체크와 취소, 지난 할 일 모두 오늘로)를 부른다
import type { RoomItemKind } from '@starlit-days/pixel-art';
import type { TodoDay, TodoView } from '@starlit-days/shared';
import { apiPath, request } from '../auth/api';

// 한 번짜리는 날짜를, 반복은 요일과 키울 물건을 보낸다. 반복은 오늘부터 시작한다
export type NewTodo =
  | { title: string; date: string }
  | { title: string; weekdays: number[]; item: RoomItemKind };

// 바꿀 칸만 보낸다. 한 번짜리는 날짜를, 반복은 요일과 물건을 바꿀 수 있다
export type TodoChanges = {
  title?: string;
  date?: string;
  weekdays?: number[];
  item?: RoomItemKind;
};

// date가 없으면 오늘 목록이다
export function fetchTodoDay(token: string, date?: string): Promise<TodoDay> {
  return request('GET', date ? apiPath`/todos?date=${date}` : '/todos', {
    token,
  });
}

export function createTodo(token: string, todo: NewTodo): Promise<TodoView> {
  return request('POST', '/todos', { token, body: todo });
}

export function updateTodo(
  token: string,
  id: number,
  changes: TodoChanges,
): Promise<void> {
  return request('PATCH', apiPath`/todos/${id}`, { token, body: changes });
}

export function deleteTodo(token: string, id: number): Promise<void> {
  return request('DELETE', apiPath`/todos/${id}`, { token });
}

// 그날 끝냈다고 체크하거나 체크를 취소한다
export function setTodoDone(
  token: string,
  id: number,
  date: string,
  done: boolean,
): Promise<void> {
  return request(
    done ? 'PUT' : 'DELETE',
    apiPath`/todos/${id}/completions/${date}`,
    {
      token,
    },
  );
}

export function moveOverdueToToday(token: string): Promise<void> {
  return request('POST', '/todos/overdue/move-to-today', { token });
}
