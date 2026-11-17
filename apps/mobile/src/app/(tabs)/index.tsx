// 「오늘」 탭(로그인한 회원의 첫 화면). 날짜 줄로 고른 날의 할 일을 보이고, 체크·지난 할 일 정리·할 일 더하기를 한다.
// 체크하면 화면 아래에 펫이 잠깐 나와 한마디 한다
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../auth/messages';
import { CheckCheer, type CheerCue } from '../../pet/check-cheer';
import { ALL_DONE_LINES, CHECK_LINES, petName, pickOne } from '../../pet/lines';
import * as api from '../../todos/api';
import { dateLabel, repeatLabel, shortDateLabel } from '../../todos/dates';
import { useTodoDay } from '../../todos/todo-day-context';
import { WeekStrip } from '../../todos/week-strip';
import { confirm } from '../../ui/confirm';
import { useReduceMotion } from '../../ui/motion';
import { colors, fonts, styles } from '../../ui/styles';
import { Text } from '../../ui/text';

export default function HomeScreen() {
  const { me, reloadMe, withSession, refreshTimeZone } = useAuth();
  const [day, setDay] = useTodoDay();
  // 날짜 줄에서 고른 날. null이면 오늘을 따라간다(하루가 바뀌면 새 오늘을 보인다)
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  // 체크할 때 펫이 하는 말. 바로 앞에 한 말은 다시 고르지 않는다
  const [cheer, setCheer] = useState<CheerCue | null>(null);
  const lastLine = useRef<string | null>(null);
  // 날을 빨리 바꾸면 늦게 온 앞 응답을 버린다
  const latest = useRef(0);
  // 받는 중인 목록 요청의 번호. 없으면 0이다
  const loading = useRef(0);

  async function fetchDay(): Promise<api.TodoDay> {
    // 앱을 켤 때 내 정보를 받지 못했으면 먼저 다시 받는다. 아직 고르지 않은 단계가 있으면 그 화면으로 간다
    if (!me) await reloadMe();
    return withSession((token) => api.fetchTodoDay(token, picked ?? undefined));
  }

  // 받은 뒤에만 상태를 바꾼다(effect에서 불러도 렌더링이 바로 이어지지 않는다)
  function load(): Promise<void> {
    const request = ++latest.current;
    loading.current = request;
    return fetchDay()
      .then(
        (next) => {
          if (request !== latest.current) return;
          setDay(next);
          setError(null);
        },
        (caught: unknown) => {
          // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
          if (request === latest.current && !isUnauthenticated(caught)) {
            setError(errorMessage(caught));
          }
        },
      )
      .finally(() => {
        if (loading.current === request) loading.current = 0;
      });
  }

  // 처음 열 때, 날을 바꿀 때, 만들기·고치기 화면에서 돌아올 때 받는다
  const loadDay = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    if (focused) loadDay();
  }, [focused, picked]);

  // 앱이 다시 앞으로 오면 기기 시간대를 알린 뒤 다시 받는다(그 사이 하루가 바뀌었을 수 있다)
  const onForeground = useEffectEvent(async () => {
    if (!focused) return;
    await refreshTimeZone().catch(() => undefined);
    await load();
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void onForeground();
    });
    return () => subscription.remove();
  }, []);

  // 체크는 바로 바꿔 보이고, 실패하면 다시 받아 맞춘다
  async function toggle(todo: api.Todo) {
    if (!day) return;
    const { date } = day;
    const done = !todo.done;
    if (done) {
      // 오늘 할 일을 이 체크로 모두 끝냈으면 다 끝낸 말을 한다
      const allDone =
        date === day.today &&
        day.todos.every((item) => item.id === todo.id || item.done);
      const line = pickOne(
        allDone ? ALL_DONE_LINES : CHECK_LINES,
        lastLine.current,
      );
      lastLine.current = line;
      setCheer((now) => ({ id: (now?.id ?? 0) + 1, line }));
    }
    // 받는 중인 목록은 이 체크 전의 서버 상태라 늦게 오면 체크를 되돌린다. 버리고 저장한 뒤 다시 받는다
    const stale = loading.current !== 0;
    if (stale) latest.current++;
    setDay((current) =>
      current?.date === date
        ? {
            ...current,
            todos: current.todos.map((item) =>
              item.id === todo.id ? { ...item, done } : item,
            ),
          }
        : current,
    );
    try {
      await withSession((token) => api.setTodoDone(token, todo.id, date, done));
      if (stale) await load();
    } catch (caught) {
      if (isUnauthenticated(caught)) return;
      await load();
      setError(errorMessage(caught));
    }
  }

  // 지난 할 일 칸의 버튼들. 끝나면 목록을 다시 받는다
  async function act(call: (token: string) => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await withSession(call);
      await load();
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(todo: api.Todo) {
    const ok = await confirm(
      '할 일을 지울까요?',
      `${todo.title}\n지운 할 일은 목록에서 사라져요.`,
      '지우기',
    );
    if (ok) await act((token) => api.deleteTodo(token, todo.id));
  }

  function edit(todo: api.Todo) {
    router.push({ pathname: '/todos/[id]', params: { id: String(todo.id) } });
  }

  const isToday = day?.date === day?.today;
  // 앞으로 올 날은 그날이 되어야 체크한다
  const canCheck = !!day && day.date <= day.today;

  const kind = me?.avatar?.pet;
  return (
    <View style={local.screen}>
      <ScrollView
        style={local.scroll}
        contentContainerStyle={[
          local.content,
          // 아래 안전 영역은 탭 바가 맡는다
          { paddingTop: insets.top + 16 },
        ]}
      >
        <Text style={styles.title} accessibilityRole="header">
          할 일
        </Text>

        {day && (
          <>
            <WeekStrip
              date={picked ?? day.today}
              today={day.today}
              onSelect={(date) => setPicked(date === day.today ? null : date)}
            />
            <Text style={local.dateTitle}>
              {dateLabel(day.date)}
              {isToday && ' · 오늘'}
            </Text>

            {isToday && day.overdue.length > 0 && (
              <View style={local.card}>
                <View style={local.cardHeader}>
                  <Text style={local.cardTitle} accessibilityRole="header">
                    지난 할 일 {day.overdue.length}개
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => act(api.moveOverdueToToday)}
                    style={[styles.smallButton, busy && styles.disabled]}
                  >
                    <Text style={styles.smallButtonText}>모두 오늘로</Text>
                  </Pressable>
                </View>
                {day.overdue.map((todo) => (
                  <View key={todo.id} style={local.overdueItem}>
                    <Text style={local.todoTitle}>{todo.title}</Text>
                    <Text style={styles.note}>{shortDateLabel(todo.date)}</Text>
                    <View style={local.actions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${todo.title} 오늘로`}
                        disabled={busy}
                        onPress={() =>
                          act((token) =>
                            api.updateTodo(token, todo.id, { date: day.today }),
                          )
                        }
                        style={[styles.smallButton, busy && styles.disabled]}
                      >
                        <Text style={styles.smallButtonText}>오늘로</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${todo.title} 다른 날로`}
                        disabled={busy}
                        onPress={() => edit(todo)}
                        style={[styles.smallButton, busy && styles.disabled]}
                      >
                        <Text style={styles.smallButtonText}>다른 날로</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${todo.title} 지우기`}
                        disabled={busy}
                        onPress={() => remove(todo)}
                        style={[styles.smallButton, busy && styles.disabled]}
                      >
                        <Text
                          style={[
                            styles.smallButtonText,
                            { color: colors.danger },
                          ]}
                        >
                          지우기
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {!canCheck && day.todos.length > 0 && (
              <Text style={styles.note}>
                앞으로 올 날은 그날 체크할 수 있어요.
              </Text>
            )}
            {day.todos.length === 0 && (
              <Text style={styles.note}>
                {isToday ? '오늘 할 일이 없어요.' : '이날 할 일이 없어요.'}
              </Text>
            )}
            <View style={local.list}>
              {day.todos.map((todo) => (
                <View key={todo.id} style={local.row}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={todo.title}
                    aria-checked={todo.done}
                    aria-disabled={!canCheck}
                    disabled={!canCheck}
                    onPress={() => toggle(todo)}
                    style={local.checkTarget}
                  >
                    <View
                      style={[
                        local.box,
                        todo.done && local.boxDone,
                        !canCheck && styles.disabled,
                      ]}
                    >
                      {todo.done && <View style={local.checkMark} />}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${todo.title} 고치기`}
                    onPress={() => edit(todo)}
                    style={local.rowText}
                  >
                    <Text style={[local.todoTitle, todo.done && local.done]}>
                      {todo.title}
                    </Text>
                    {todo.weekdays && (
                      <Text style={styles.note}>
                        {repeatLabel(todo.weekdays)}
                      </Text>
                    )}
                  </Pressable>
                </View>
              ))}
            </View>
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
            onPress={load}
            style={styles.quietButton}
          >
            <Text style={styles.quietButtonText}>다시 불러오기</Text>
          </Pressable>
        )}
        {day && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/todos/new')}
            style={styles.button}
          >
            <Text style={styles.buttonText}>할 일 더하기</Text>
          </Pressable>
        )}
      </ScrollView>
      {kind && (
        <CheckCheer
          kind={kind}
          name={petName(kind, me?.petNames)}
          cue={cheer}
          animate={focused && !reduce}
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
    gap: 16,
    paddingHorizontal: 24,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  dateTitle: {
    fontFamily: fonts.body,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.accent,
  },
  overdueItem: {
    gap: 4,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  list: {
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
  },
  checkTarget: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.outline,
  },
  boxDone: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  // 왼쪽·아래 테두리만 그린 상자를 돌려 체크 표시를 만든다
  checkMark: {
    width: 12,
    height: 7,
    marginTop: -3,
    borderLeftWidth: 2.5,
    borderBottomWidth: 2.5,
    borderColor: colors.onAccent,
    transform: [{ rotate: '-45deg' }],
  },
  rowText: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 6,
  },
  todoTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },
  done: {
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
});
