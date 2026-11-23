// 할 일을 고치거나 지우는 화면. 「할 일」 탭의 목록에서 할 일을 누르거나 지난 할 일의 「다른 날로」에서 연다
import { useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { cachedTodo } from '../../todos/queries';
import { TodoForm } from '../../todos/todo-form';

export default function EditTodoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useQueryClient();
  // 처음 열 때 받아 둔 목록의 할 일로 고친다. 지우고 돌아가는 동안 목록을 다시 받아도 화면이 바뀌지 않는다
  const [opened] = useState(() => cachedTodo(client, id));
  // 웹에서 주소로 바로 열어 받아 둔 목록에 없으면 할 일 탭으로 보낸다
  if (!opened) return <Redirect href="/todos" />;
  return <TodoForm today={opened.today} todo={opened.todo} />;
}
