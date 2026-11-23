// 할 일 목록 쿼리와 체크·만들기·고치기·지우기·지난 할 일 옮기기 뮤테이션. 오늘 목록은 할 일 탭·탭 배지·만들기 화면이 같은 캐시를 쓴다
import {
  type QueryClient,
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  DAILY_STAR_CAP,
  type TodoDay,
  type TodoView,
} from '@starlit-days/shared';
import { useAuth } from '../auth/auth-context';
import * as api from './api';

// 날짜 없이 받은 오늘 목록은 'today'에 둔다. 하루가 바뀌면 서버가 새 오늘의 목록을 준다
export const todoKeys = {
  all: ['todos'] as const,
  days: ['todos', 'day'] as const,
  day: (date: string | null) => ['todos', 'day', date ?? 'today'] as const,
};
const TOGGLE = ['todos', 'toggle'] as const;

// 받은 목록이 있는 캐시 자리. 할 일 탭은 오늘을 날짜 없이(null) 고르므로 오늘의 목록은 늘 'today'에 있다
const keyOf = (day: TodoDay) =>
  todoKeys.day(day.date === day.today ? null : day.date);

// 그날 목록. date가 null이면 오늘이다. subscribed가 false면(다른 탭) 받지 않고, 다시 true가 되면 다시 받는다.
// 날을 바꾸면 새 날을 받을 때까지 앞 날의 목록을 둔다(날짜 줄과 진행 카드가 사라졌다 나타나지 않게)
export function useTodoDayQuery(date: string | null, subscribed = true) {
  const { me, reloadMe, withSession } = useAuth();
  return useQuery({
    queryKey: todoKeys.day(date),
    queryFn: async () => {
      // 앱을 켤 때 내 정보를 받지 못했으면 먼저 다시 받는다. 아직 고르지 않은 단계가 있으면 그 화면으로 간다
      if (!me) await reloadMe();
      return withSession((token) => api.fetchTodoDay(token, date ?? undefined));
    },
    placeholderData: keepPreviousData,
    subscribed,
  });
}

// 체크(또는 취소) 한 번의 결과. 오늘 날짜의 체크만 그날 체크라 물건이 자라고, 그날 별을 받은 체크가 10개보다 적으면 별도 받는다.
// allDone은 오늘 할 일을 이 체크로 모두 끝냈는지다
export type Check = {
  done: boolean;
  sameDay: boolean;
  star: boolean;
  allDone: boolean;
};

export function checkOf(day: TodoDay, todo: TodoView): Check {
  const done = !todo.done;
  const isToday = day.date === day.today;
  const sameDay = done && isToday;
  const star =
    sameDay && day.todos.filter((item) => item.star).length < DAILY_STAR_CAP;
  const allDone =
    sameDay && day.todos.every((item) => item.id === todo.id || item.done);
  return { done, sameDay, star, allDone };
}

type Toggle = {
  // 체크한 할 일이 보이는 목록. 날을 바꾸는 중이면 앞 날의 목록이다
  day: TodoDay;
  todo: TodoView;
  check: Check;
};

// 체크는 바로 바꿔 보이고, 저장한 뒤 다시 받아 그날 체크·받은 별을 서버와 맞춘다(목록에 없는 지운 할 일의 그날 체크도 하루 10개에 들고,
// 앞 체크를 취소하면 다음 체크가 별을 받는다). 실패해도 다시 받아 맞춘다. 여러 체크를 빨리 저장하면 마지막 저장이 끝난 뒤에 한 번만 다시 받는다.
// 먼저 끝난 저장 뒤에 받으면 아직 저장하지 않은 체크가 되돌아 보인다(https://tkdodo.eu/blog/concurrent-optimistic-updates-in-react-query)
export function useToggleTodo(onError: (error: unknown) => void) {
  const { withSession } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationKey: TOGGLE,
    mutationFn: ({ day, todo, check }: Toggle) =>
      withSession((token) =>
        api.setTodoDone(token, todo.id, day.date, check.done),
      ),
    onMutate: ({ day, todo, check }) => {
      const key = keyOf(day);
      // 받는 중인 목록은 이 체크 전의 서버 상태라 늦게 오면 체크를 되돌린다. 버리고 저장한 뒤 다시 받는다.
      // 취소와 받기 전 상태로 되돌리기는 부르는 즉시 끝나서 기다리지 않고 바로 체크를 바꿔 보인다
      void client.cancelQueries({ queryKey: key });
      const { done, sameDay, star } = check;
      client.setQueryData<TodoDay>(key, (current) =>
        current?.date === day.date
          ? {
              ...current,
              todos: current.todos.map((item) =>
                item.id === todo.id ? { ...item, done, sameDay, star } : item,
              ),
            }
          : current,
      );
    },
    onError,
    onSettled: () =>
      client.isMutating({ mutationKey: TOGGLE }) === 1
        ? client.invalidateQueries({ queryKey: todoKeys.all })
        : undefined,
  });
}

// 저장한 뒤 할 일 목록(보이는 날과 탭 배지의 오늘)을 다시 받는다. 다시 받을 때까지 뮤테이션이 끝나지 않아 그동안 버튼을 막는다
function useTodoSave<T>(save: (token: string, value: T) => Promise<unknown>) {
  const { withSession } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: T) => withSession((token) => save(token, value)),
    onSuccess: () => client.invalidateQueries({ queryKey: todoKeys.all }),
  });
}

export const useCreateTodo = () =>
  useTodoSave((token, todo: api.NewTodo) => api.createTodo(token, todo));

export const useUpdateTodo = () =>
  useTodoSave(
    (token, { id, changes }: { id: number; changes: api.TodoChanges }) =>
      api.updateTodo(token, id, changes),
  );

export const useDeleteTodo = () =>
  useTodoSave((token, id: number) => api.deleteTodo(token, id));

export const useMoveOverdueToToday = () =>
  useTodoSave<void>((token) => api.moveOverdueToToday(token));

// 받아 둔 목록(어느 날이든)과 지난 할 일에서 그 할 일과 그때의 오늘을 찾는다. 반복 할 일은 날마다 같은 칸이고,
// 한 번짜리는 한 날의 목록에만 있다
export function cachedTodo(
  client: QueryClient,
  id: string,
): { today: string; todo: TodoView } | null {
  for (const [, day] of client.getQueriesData<TodoDay>({
    queryKey: todoKeys.days,
  })) {
    const todo =
      day &&
      [...day.todos, ...day.overdue].find((item) => String(item.id) === id);
    if (day && todo) return { today: day.today, todo };
  }
  return null;
}

// 받아 둔 목록의 오늘. 탭 배지가 오늘 목록을 늘 받아 둔다
export function cachedToday(client: QueryClient): string | null {
  return (
    client.getQueryData<TodoDay>(todoKeys.day(null))?.today ??
    client
      .getQueriesData<TodoDay>({ queryKey: todoKeys.days })
      .find(([, day]) => day)?.[1]?.today ??
    null
  );
}
