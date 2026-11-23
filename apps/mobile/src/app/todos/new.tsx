// 새 할 일을 만드는 화면. 「할 일」 탭의 ＋ 버튼에서 연다
import { useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { cachedToday } from '../../todos/queries';
import { TodoForm } from '../../todos/todo-form';

export default function NewTodoScreen() {
  const client = useQueryClient();
  // 오늘은 처음 열 때 받아 둔 목록에서 정한다. 목록을 다시 받아도 고르던 칸이 바뀌지 않는다
  const [today] = useState(() => cachedToday(client));
  // 웹에서 주소로 바로 열어 받아 둔 목록이 없으면 할 일 탭으로 보낸다
  if (!today) return <Redirect href="/todos" />;
  return <TodoForm today={today} todo={null} />;
}
