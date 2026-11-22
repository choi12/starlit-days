// 할 일 api(날짜별 목록, 만들기·고치기·지우기, 체크와 취소, 지난 할 일 모두 오늘로)를 부른다
import type { RoomItemKind } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// date는 한 번짜리면 그날, 반복이면 시작한 날이다. weekdays(월요일 1 ~ 일요일 7)가 null이면 한 번짜리다.
// item은 반복 할 일로 키우는 물건이다(한 번짜리와 물건을 고르기 전에 만든 반복 할 일은 null).
// done은 받은 목록의 날짜에 끝냈는지, sameDay는 그 체크가 그날 한 체크(그날 체크, 물건이 자란다)인지,
// star는 그 체크로 별을 받았는지(그날 체크 가운데 체크한 차례로 하루 10번째까지)다. 끝내지 않았으면 둘 다 false다
export type Todo = {
  id: number;
  title: string;
  date: string;
  weekdays: number[] | null;
  item: RoomItemKind | null;
  done: boolean;
  sameDay: boolean;
  star: boolean;
};

// today는 서버가 회원의 시간대·하루 시각으로 센 오늘이고, date는 받은 목록의 날이다.
// overdue는 오늘 전 날짜인데 끝내지 않은 한 번짜리 할 일이다
export type TodoDay = {
  today: string;
  date: string;
  todos: Todo[];
  overdue: Todo[];
};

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
  return request('GET', date ? `/todos?date=${date}` : '/todos', { token });
}

export function createTodo(token: string, todo: NewTodo): Promise<Todo> {
  return request('POST', '/todos', { token, body: todo });
}

export function updateTodo(
  token: string,
  id: number,
  changes: TodoChanges,
): Promise<void> {
  return request('PATCH', `/todos/${id}`, { token, body: changes });
}

export function deleteTodo(token: string, id: number): Promise<void> {
  return request('DELETE', `/todos/${id}`, { token });
}

// 그날 끝냈다고 체크하거나 체크를 취소한다
export function setTodoDone(
  token: string,
  id: number,
  date: string,
  done: boolean,
): Promise<void> {
  return request(done ? 'PUT' : 'DELETE', `/todos/${id}/completions/${date}`, {
    token,
  });
}

export function moveOverdueToToday(token: string): Promise<void> {
  return request('POST', '/todos/overdue/move-to-today', { token });
}
