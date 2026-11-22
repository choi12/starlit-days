// 할 일을 고치거나 지우는 화면. 홈의 목록에서 할 일을 누르거나 지난 할 일의 「다른 날로」에서 연다
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TodoForm } from '../../todos/todo-form';
import { useTodoDay } from '../../todos/todo-day-context';

export default function EditTodoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [day] = useTodoDay();
  // 처음 열 때의 할 일로 고친다. 지우고 돌아가는 동안 홈이 목록을 다시 받아도 화면이 바뀌지 않는다
  const [opened] = useState(() => {
    const todo = [...(day?.todos ?? []), ...(day?.overdue ?? [])].find(
      (item) => String(item.id) === id,
    );
    return day && todo ? { today: day.today, todo } : null;
  });
  // 웹에서 주소로 바로 열어 홈이 받은 목록에 없으면 홈으로 보낸다
  if (!opened) return <Redirect href="/todos" />;
  return <TodoForm today={opened.today} todo={opened.todo} />;
}
