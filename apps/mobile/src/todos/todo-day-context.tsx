// 홈이 마지막으로 받은 날의 할 일 목록을 할 일 만들기·고치기 화면과 같이 쓰는 Context
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  use,
  useState,
} from 'react';
import type { TodoDay } from '@starlit-days/shared';
import { useAuth } from '../auth/auth-context';

type TodoDayState = [TodoDay | null, Dispatch<SetStateAction<TodoDay | null>>];

const TodoDayContext = createContext<TodoDayState | null>(null);

export function TodoDayProvider({ children }: { children: ReactNode }) {
  const signedIn = useAuth().status === 'signed-in';
  const [day, setDay] = useState<TodoDay | null>(null);
  // 로그아웃하면 비워서 다음에 들어오는 회원에게 앞 회원의 목록이 보이지 않게 한다
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [wasSignedIn, setWasSignedIn] = useState(signedIn);
  if (wasSignedIn !== signedIn) {
    setWasSignedIn(signedIn);
    if (!signedIn) setDay(null);
  }

  return <TodoDayContext value={[day, setDay]}>{children}</TodoDayContext>;
}

export function useTodoDay(): TodoDayState {
  const state = use(TodoDayContext);
  if (!state) throw new Error('TodoDayProvider 밖에서 useTodoDay를 썼다');
  return state;
}
