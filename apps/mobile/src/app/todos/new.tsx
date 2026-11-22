// 새 할 일을 만드는 화면. 홈의 「할 일 더하기」에서 연다
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { TodoForm } from '../../todos/todo-form';
import { useTodoDay } from '../../todos/todo-day-context';

export default function NewTodoScreen() {
  const [day] = useTodoDay();
  // 오늘은 처음 열 때 정한다. 홈이 목록을 다시 받아도 고르던 칸이 바뀌지 않는다
  const [today] = useState(day?.today);
  // 웹에서 주소로 바로 열어 홈이 받은 목록이 없으면 홈으로 보낸다
  if (!today) return <Redirect href="/todos" />;
  return <TodoForm today={today} todo={null} />;
}
