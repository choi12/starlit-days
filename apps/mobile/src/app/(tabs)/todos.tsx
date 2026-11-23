// 「할 일」 탭(하단 가운데). 오늘 진행, 날짜 줄로 고른 날의 할 일 노트(끝낸 일은 아래 묶음), 지난 할 일 정리를 보이고
// 오른쪽 아래 떠 있는 ＋로 할 일을 더한다. 체크하면 화면 아래에 펫이 잠깐 나와 한마디 한다
import { plusIcon } from '@starlit-days/pixel-art';
import type { TodoView } from '@starlit-days/shared';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../auth/messages';
import { CheckCheer, type CheerCue } from '../../pet/check-cheer';
import { ALL_DONE_LINES, checkLines, petName, pickOne } from '../../pet/lines';
import { OverdueList } from '../../todos/overdue-list';
import { Progress } from '../../todos/progress';
import {
  checkOf,
  useDeleteTodo,
  useMoveOverdueToToday,
  useTodoDayQuery,
  useToggleTodo,
  useUpdateTodo,
} from '../../todos/queries';
import { TodoPage } from '../../todos/todo-page';
import { WeekStrip } from '../../todos/week-strip';
import { confirm } from '../../ui/confirm';
import { showToast } from '../../ui/dialog';
import { successHaptic, tapHaptic } from '../../ui/haptics';
import { useReduceMotion } from '../../ui/motion';
import { PixelArt } from '../../ui/pixel-art';
import { useTabBarSpace } from '../../ui/tab-bar';
import { useTutorialTarget } from '../../tutorial/tutorial-targets';
import { colors, styles } from '../../ui/styles';
import { Text } from '../../ui/text';

const PLUS = plusIcon(colors.onPrimary);

export default function TodosScreen() {
  const { me } = useAuth();
  // 날짜 줄에서 고른 날. null이면 오늘을 따라간다(하루가 바뀌면 새 오늘을 보인다)
  const [picked, setPicked] = useState<string | null>(null);
  const focused = useIsFocused();
  // 처음 열 때, 날을 바꿀 때, 만들기·고치기 화면에서 돌아올 때 받는다
  const query = useTodoDayQuery(picked, focused);
  const day = query.data;
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  // 튜토리얼이 가리키는 ＋ 버튼
  const addTarget = useTutorialTarget('add');
  // 체크할 때 펫이 하는 말. 바로 앞에 한 말은 다시 고르지 않는다
  const [cheer, setCheer] = useState<CheerCue | null>(null);
  const lastLine = useRef<string | null>(null);

  // 체크·정리가 실패한 까닭. 날을 바꾸거나 다른 탭에 다녀오면 지운다
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [actionError, setActionError] = useState<string | null>(null);
  const [errorFor, setErrorFor] = useState({ picked, focused });
  if (errorFor.picked !== picked || errorFor.focused !== focused) {
    setErrorFor({ picked, focused });
    setActionError(null);
  }
  // 다시 로그인하지 못했으면 로그인 화면으로 넘어가서 알릴 것이 없다
  const fail = (caught: unknown) => {
    if (!isUnauthenticated(caught)) setActionError(errorMessage(caught));
  };
  const toggleTodo = useToggleTodo(fail);
  const moveAll = useMoveOverdueToToday();
  const update = useUpdateTodo();
  const remove = useDeleteTodo();
  const busy = moveAll.isPending || update.isPending || remove.isPending;

  function toggle(todo: TodoView) {
    if (!day) return;
    const check = checkOf(day, todo);
    if (check.done) {
      // 오늘 할 일을 이 체크로 모두 끝냈으면 다 끝낸 말을 한다
      const line = pickOne(
        check.allDone
          ? ALL_DONE_LINES
          : checkLines(day.date === day.today, check.star),
        lastLine.current,
      );
      lastLine.current = line;
      setCheer((now) => ({ id: (now?.id ?? 0) + 1, line }));
      if (check.allDone) successHaptic();
      else tapHaptic();
    }
    toggleTodo.mutate({ day, todo, check });
  }

  // 지난 할 일 칸의 버튼들. 목록을 다시 받을 때까지 기다리고, 해냈는지 돌려준다
  async function act(save: () => Promise<unknown>): Promise<boolean> {
    setActionError(null);
    try {
      await save();
      return true;
    } catch (caught) {
      fail(caught);
      return false;
    }
  }

  async function removeTodo(todo: TodoView) {
    const ok = await confirm(
      '할 일을 지울까요?',
      `${todo.title}\n지운 할 일은 목록에서 사라져요.`,
      '지우기',
    );
    if (ok && (await act(() => remove.mutateAsync(todo.id))))
      showToast('할 일을 지웠어요.');
  }

  function edit(todo: TodoView) {
    router.push({ pathname: '/todos/[id]', params: { id: String(todo.id) } });
  }

  const loadError =
    query.error && !isUnauthenticated(query.error)
      ? errorMessage(query.error)
      : null;
  const error = actionError ?? loadError;
  const isToday = day?.date === day?.today;
  const kind = me?.avatar?.pet;

  return (
    <View style={local.screen}>
      <ScrollView
        style={local.scroll}
        contentContainerStyle={[
          local.content,
          // 떠 있는 탭 판과 ＋ 단추가 마지막 할 일을 가리지 않게 아래를 비운다
          { paddingTop: insets.top + 16, paddingBottom: tabSpace + 72 },
        ]}
      >
        <Text style={styles.title} accessibilityRole="header">
          할 일
        </Text>

        {day && (
          <>
            {/* 날을 바꿔도 날짜 줄이 들썩이지 않게 진행 카드는 어느 날이든 같은 자리·높이로 둔다 */}
            <Progress
              done={day.todos.filter((todo) => todo.done).length}
              total={day.todos.length}
              today={isToday}
            />
            <WeekStrip
              date={picked ?? day.today}
              today={day.today}
              onSelect={(date) => setPicked(date === day.today ? null : date)}
            />

            {isToday && day.overdue.length > 0 && (
              <OverdueList
                overdue={day.overdue}
                busy={busy}
                onMoveAll={() => void act(() => moveAll.mutateAsync())}
                onMoveToday={(todo) =>
                  void act(() =>
                    update.mutateAsync({
                      id: todo.id,
                      changes: { date: day.today },
                    }),
                  )
                }
                onEdit={edit}
                onRemove={(todo) => void removeTodo(todo)}
              />
            )}

            <TodoPage day={day} kind={kind} onToggle={toggle} onEdit={edit} />
          </>
        )}

        {!day && !error && <Text style={styles.note}>불러오는 중이에요.</Text>}
        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        {!day && error && (
          <Pressable
            accessibilityRole="button"
            onPress={() => void query.refetch()}
            style={({ pressed }) => [
              styles.quietButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quietButtonText}>다시 불러오기</Text>
          </Pressable>
        )}
      </ScrollView>
      {day && (
        <Pressable
          ref={addTarget}
          accessibilityRole="button"
          accessibilityLabel="할 일 더하기"
          onPress={() => router.push('/todos/new')}
          style={[local.fab, { bottom: tabSpace }]}
        >
          {({ pressed }) => (
            <>
              <View style={local.fabShadow} />
              <View style={[local.fabFace, pressed && local.fabFacePressed]}>
                <PixelArt grid={PLUS} cell={3} />
              </View>
            </>
          )}
        </Pressable>
      )}
      {kind && (
        <CheckCheer
          kind={kind}
          name={petName(kind, me?.petNames)}
          cue={cheer}
          animate={focused && !reduce}
          bottom={tabSpace + 72}
        />
      )}
    </View>
  );
}

const local = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 넓은 웹 화면에서도 목록이 한 줄로 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 14,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  // 오른쪽 아래 떠 있는 크림 동그라미 ＋. 누르면 아래 그림자만큼 내려앉는다
  // 동그란 ＋ 단추. 아래 테두리로 그림자를 두면 iOS가 동그라미 아래를 평평한 띠로 잘라 그려서,
  // 같은 크기의 그림자 동그라미를 5 아래에 깔고 누르면 크림 동그라미가 그 위로 내려앉는다
  fab: {
    position: 'absolute',
    right: 20,
    width: 60,
    height: 65,
  },
  fabShadow: {
    position: 'absolute',
    top: 5,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.creamShadow,
  },
  fabFace: {
    position: 'absolute',
    top: 0,
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: colors.cream,
  },
  fabFacePressed: {
    top: 5,
  },
});
