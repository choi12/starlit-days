// 「할 일」 탭(하단 가운데). 오늘 진행, 날짜 줄로 고른 날의 할 일 카드(끝낸 일은 아래 묶음), 지난 할 일 정리를 보이고
// 오른쪽 아래 떠 있는 ＋로 할 일을 더한다. 체크하면 화면 아래에 펫이 잠깐 나와 한마디 한다
import {
  ROOM_ITEM_KINDS,
  ROOM_WALL,
  checkIcon,
  pet,
  plusIcon,
  roomItem,
  spark,
  type Grid,
  type RoomItemKind,
} from '@starlit-days/pixel-art';
import {
  DAILY_STAR_CAP,
  type TodoDay,
  type TodoView,
} from '@starlit-days/shared';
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
import { ALL_DONE_LINES, checkLines, petName, pickOne } from '../../pet/lines';
import * as api from '../../todos/api';
import { dateLabel, repeatLabel, shortDateLabel } from '../../todos/dates';
import { useTodoDay } from '../../todos/todo-day-context';
import { WeekStrip } from '../../todos/week-strip';
import { confirm } from '../../ui/confirm';
import { showToast } from '../../ui/dialog';
import { successHaptic, tapHaptic } from '../../ui/haptics';
import { useReduceMotion } from '../../ui/motion';
import { PixelArt, fitCell } from '../../ui/pixel-art';
import { useTabBarSpace } from '../../ui/tab-bar';
import { useTutorialTarget } from '../../tutorial/tutorial-targets';
import { colors, fonts, styles } from '../../ui/styles';
import { Text } from '../../ui/text';

export default function TodosScreen() {
  const { me, reloadMe, withSession, refreshTimeZone } = useAuth();
  const [day, setDay] = useTodoDay();
  // 날짜 줄에서 고른 날. null이면 오늘을 따라간다(하루가 바뀌면 새 오늘을 보인다)
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  // 튜토리얼이 가리키는 ＋ 버튼
  const addTarget = useTutorialTarget('add');
  // 체크할 때 펫이 하는 말. 바로 앞에 한 말은 다시 고르지 않는다
  const [cheer, setCheer] = useState<CheerCue | null>(null);
  const lastLine = useRef<string | null>(null);
  // 날을 빨리 바꾸면 늦게 온 앞 응답을 버린다
  const latest = useRef(0);
  // 받는 중인 목록 요청의 번호. 없으면 0이다
  const loading = useRef(0);
  // 저장 중인 체크 수. 모두 저장한 뒤에 한 번 다시 받는다(먼저 끝난 저장 뒤에 받으면 아직 저장하지 않은 체크가 되돌아 보인다)
  const saving = useRef(0);

  async function fetchDay(): Promise<TodoDay> {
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

  // 체크는 바로 바꿔 보이고, 저장한 뒤 다시 받아 그날 체크·받은 별을 서버와 맞춘다
  // (목록에 없는 지운 할 일의 그날 체크도 하루 10개에 들고, 앞 체크를 취소하면 다음 체크가 별을 받는다). 실패해도 다시 받아 맞춘다
  async function toggle(todo: TodoView) {
    if (!day) return;
    const { date } = day;
    const done = !todo.done;
    // 오늘 날짜의 체크만 그날 체크라 물건이 자라고, 그날 별을 받은 체크가 10개보다 적으면 별도 받는다
    const sameDay = done && date === day.today;
    const star =
      sameDay && day.todos.filter((item) => item.star).length < DAILY_STAR_CAP;
    if (done) {
      // 오늘 할 일을 이 체크로 모두 끝냈으면 다 끝낸 말을 한다
      const allDone =
        date === day.today &&
        day.todos.every((item) => item.id === todo.id || item.done);
      const line = pickOne(
        allDone ? ALL_DONE_LINES : checkLines(date === day.today, star),
        lastLine.current,
      );
      lastLine.current = line;
      setCheer((now) => ({ id: (now?.id ?? 0) + 1, line }));
      if (allDone) successHaptic();
      else tapHaptic();
    }
    // 받는 중인 목록은 이 체크 전의 서버 상태라 늦게 오면 체크를 되돌린다. 버리고 저장한 뒤 다시 받는다
    const stale = loading.current !== 0;
    if (stale) latest.current++;
    setDay((current) =>
      current?.date === date
        ? {
            ...current,
            todos: current.todos.map((item) =>
              item.id === todo.id ? { ...item, done, sameDay, star } : item,
            ),
          }
        : current,
    );
    saving.current++;
    try {
      await withSession((token) => api.setTodoDone(token, todo.id, date, done));
    } catch (caught) {
      if (isUnauthenticated(caught)) return;
      await load();
      setError(errorMessage(caught));
      return;
    } finally {
      saving.current--;
    }
    if (saving.current === 0) await load();
  }

  // 지난 할 일 칸의 버튼들. 끝나면 목록을 다시 받고, 해냈는지 돌려준다
  async function act(call: (token: string) => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await withSession(call);
      await load();
      return true;
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function remove(todo: TodoView) {
    const ok = await confirm(
      '할 일을 지울까요?',
      `${todo.title}\n지운 할 일은 목록에서 사라져요.`,
      '지우기',
    );
    if (ok && (await act((token) => api.deleteTodo(token, todo.id))))
      showToast('할 일을 지웠어요.');
  }

  function edit(todo: TodoView) {
    router.push({ pathname: '/todos/[id]', params: { id: String(todo.id) } });
  }

  const isToday = day?.date === day?.today;
  // 앞으로 올 날은 그날이 되어야 체크한다
  const canCheck = !!day && day.date <= day.today;
  // 오늘이나 앞으로 올 날이면 그날 체크로 보상(별·물건 자라기)을 받는다
  const rewarding = !!day && day.date >= day.today;
  const remaining = day?.todos.filter((todo) => !todo.done) ?? [];
  const finished = day?.todos.filter((todo) => todo.done) ?? [];

  const kind = me?.avatar?.pet;

  // 노트 한 줄: 도트 체크 칸, 할 일(반복이면 아래에 요일), 오른쪽에 키우는 물건. 끝낸 일은 줄을 긋는다
  function line(todo: TodoView) {
    return (
      <View key={todo.id} style={local.line}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={todo.title}
          aria-checked={todo.done}
          aria-disabled={!canCheck}
          disabled={!canCheck}
          onPress={() => void toggle(todo)}
          style={local.checkTarget}
        >
          <View
            style={[
              local.box,
              todo.done && local.boxDone,
              !canCheck && styles.disabled,
            ]}
          >
            {todo.done && <PixelArt grid={CHECK} cell={2} />}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${todo.title} 고치기`}
          onPress={() => edit(todo)}
          style={local.lineText}
        >
          <Text style={[local.todoTitle, todo.done && local.done]}>
            {todo.title}
          </Text>
          {todo.weekdays && (
            <Text style={local.repeat}>{repeatLabel(todo.weekdays)}</Text>
          )}
        </Pressable>
        {/* 별을 받은 체크에는 받은 별을, 키우는 물건이 있으면 그 물건을 보상으로 보인다 */}
        {todo.star && (
          <View
            style={local.earned}
            accessible
            accessibilityLabel="보상으로 별 하나를 받았어요"
          >
            <PixelArt grid={STAR_ON} cell={2} />
            <Text style={local.earnedText}>+1</Text>
          </View>
        )}
        {todo.item && (
          <View style={local.reward}>
            <View style={local.thumb} aria-hidden>
              <PixelArt
                grid={ITEM_ARTS[todo.item]}
                cell={fitCell(THUMB - 6, artSize(ITEM_ARTS[todo.item]), 2)}
              />
            </View>
            {/* 이름표는 그림보다 넓을 수 있어(「자랐어요」) 그림보다 넓은 띠 가운데에 둔다. 띠가 없으면 Android는 그림 폭에서 글자를 줄바꿈한다.
                그날 체크로만 자라서, 지난 날에는 끝내지 않았으면 「보상」을, 지난 날 체크면 「자랐어요」를 붙이지 않는다 */}
            {(todo.done ? todo.sameDay : rewarding) && (
              <View style={local.rewardTagBand}>
                <View style={local.rewardTag}>
                  <Text style={local.rewardTagText}>
                    {todo.done ? '자랐어요' : '보상'}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    );
  }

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
              done={finished.length}
              total={day.todos.length}
              today={isToday}
            />
            <WeekStrip
              date={picked ?? day.today}
              today={day.today}
              onSelect={(date) => setPicked(date === day.today ? null : date)}
            />

            {isToday && day.overdue.length > 0 && (
              <View style={local.overdue}>
                <View style={local.overdueHeader}>
                  <Text style={local.overdueTitle} accessibilityRole="header">
                    지난 할 일 {day.overdue.length}개
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => act(api.moveOverdueToToday)}
                    style={({ pressed }) => [
                      styles.smallButton,
                      busy && styles.disabled,
                      pressed && styles.smallPressed,
                    ]}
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
                        style={({ pressed }) => [
                          styles.smallButton,
                          busy && styles.disabled,
                          pressed && styles.smallPressed,
                        ]}
                      >
                        <Text style={styles.smallButtonText}>오늘로</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${todo.title} 다른 날로`}
                        disabled={busy}
                        onPress={() => edit(todo)}
                        style={({ pressed }) => [
                          styles.smallButton,
                          busy && styles.disabled,
                          pressed && styles.smallPressed,
                        ]}
                      >
                        <Text style={styles.smallButtonText}>다른 날로</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${todo.title} 지우기`}
                        disabled={busy}
                        onPress={() => remove(todo)}
                        style={({ pressed }) => [
                          styles.smallButton,
                          busy && styles.disabled,
                          pressed && styles.smallPressed,
                        ]}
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

            {/* 스프링 노트 한 장: 위 고리, 마스킹테이프 날짜, 가는 줄 위 할 일, 아래 끝낸 일 */}
            <View style={local.paperWrap}>
              <View style={local.paper}>
                <View style={local.tape}>
                  <Text style={local.tapeText} accessibilityRole="header">
                    {dateLabel(day.date)}
                    {isToday && ' · 오늘'}
                  </Text>
                </View>
                {!canCheck && day.todos.length > 0 && (
                  <Text style={local.paperNote}>
                    앞으로 올 날은 그날 체크할 수 있어요.
                  </Text>
                )}
                {day.todos.length === 0 && (
                  <View style={local.empty}>
                    {kind && (
                      <View style={local.emptyPet} aria-hidden>
                        <PixelArt grid={pet(kind)} cell={4} />
                      </View>
                    )}
                    <Text style={local.emptyText}>
                      {isToday
                        ? '오늘 할 일이 없어요.'
                        : '이날 할 일이 없어요.'}
                    </Text>
                    <Text style={local.paperNote}>
                      오른쪽 아래 ＋ 버튼으로 할 일을 더해 보세요.
                    </Text>
                  </View>
                )}
                {remaining.map(line)}
                {finished.length > 0 && (
                  <>
                    <Text style={local.doneTitle} accessibilityRole="header">
                      끝낸 일 {finished.length}
                    </Text>
                    {finished.map(line)}
                  </>
                )}
              </View>
              <View style={local.rings} aria-hidden>
                {RING_SLOTS.map((n) => (
                  <PixelArt key={n} grid={RING} cell={2} />
                ))}
              </View>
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

// 그날 진행: 할 일마다 도트 별 하나(10개를 넘으면 10칸에 나눠 채운다)와 끝낸 수. 할 일이 없어도 별 줄 높이를 둔다
function Progress({
  done,
  total,
  today,
}: {
  done: number;
  total: number;
  today: boolean;
}) {
  const when = today ? '오늘' : '이날';
  const slots = Math.min(total, 10);
  // 다 끝내기 전에는 10칸을 다 채우지 않는다(96/100을 반올림하면 다 찬 것처럼 보인다)
  const lit =
    total <= 10
      ? done
      : done === total
        ? 10
        : Math.min(9, Math.round((done / total) * 10));
  const all = total > 0 && done === total;
  const summary =
    total === 0
      ? `${when} 할 일 0개`
      : all
        ? `${when} 할 일을 다 끝냈어요!`
        : `${when} ${total}개 중 ${done}개 끝`;
  return (
    <View
      style={local.progress}
      accessible
      accessibilityLabel={
        total === 0 || all
          ? summary
          : `${when} ${total}개 중 ${done}개 끝냈어요`
      }
    >
      <View style={local.stars}>
        {Array.from({ length: slots }, (_, index) => (
          <PixelArt
            key={index}
            grid={index < lit ? STAR_ON : STAR_OFF}
            cell={3}
          />
        ))}
      </View>
      <Text style={local.progressText}>{summary}</Text>
    </View>
  );
}

const CHECK = checkIcon(colors.onAccent);
// 노트 위 스프링 고리(4×6칸)와 그 개수
const RING = ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.'].map((row) =>
  [...row].map((c) => (c === '#' ? colors.ring : null)),
);
const RING_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];
const PLUS = plusIcon(colors.onPrimary);
const STAR_ON = spark(5);
const STAR_OFF = STAR_ON.map((row) =>
  row.map((c) => (c ? colors.dimStar : null)),
);
// 할 일 카드 오른쪽에 키우는 물건의 다 자란 모습을 작게 둔다(상자 THUMB 안에 긴 쪽을 맞춘다)
const THUMB = 38;
const artSize = (grid: Grid) => Math.max(grid.length, grid[0].length);
const ITEM_ARTS = Object.fromEntries(
  ROOM_ITEM_KINDS.map((item) => [item, roomItem(item, 4)]),
) as Record<RoomItemKind, Grid>;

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
  progress: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.raised,
  },
  // 별(5칸 × 3dp) 한 줄 높이는 할 일이 없어도 둔다
  stars: {
    minHeight: 15,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  progressText: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  overdue: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  overdueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  overdueTitle: {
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
  empty: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  emptyPet: {
    padding: 12,
    marginBottom: 4,
    borderRadius: 16,
    backgroundColor: colors.artBackdrop,
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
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
  // 노트 종이와 위로 비어져 나온 스프링 고리
  paperWrap: {
    marginTop: 10,
  },
  paper: {
    paddingTop: 22,
    paddingBottom: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.paper,
  },
  rings: {
    position: 'absolute',
    top: -6,
    left: 18,
    right: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // 날짜를 붙인 분홍 마스킹테이프
  tape: {
    alignSelf: 'flex-start',
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.tape,
    transform: [{ rotate: '-2deg' }],
  },
  tapeText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  paperNote: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
  },
  // 종이의 가는 줄 하나에 할 일 하나
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.ruled,
  },
  checkTarget: {
    width: 44,
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.paper,
  },
  boxDone: {
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  lineText: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
    minHeight: 54,
    paddingVertical: 8,
  },
  todoTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.ink,
  },
  done: {
    color: colors.inkMuted,
    fontWeight: '400',
    textDecorationLine: 'line-through',
  },
  repeat: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkMuted,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: ROOM_WALL,
    overflow: 'hidden',
  },
  doneTitle: {
    marginTop: 16,
    marginBottom: 2,
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  // 끝낸 일의 받은 별
  earned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginRight: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.earned,
  },
  earnedText: {
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
  },
  // 키우는 물건 그림과 그 위에 겹친 작은 「보상」 이름표
  reward: {
    alignItems: 'center',
    paddingTop: 6,
  },
  rewardTagBand: {
    position: 'absolute',
    top: 0,
    left: -14,
    right: -14,
    alignItems: 'center',
  },
  rewardTag: {
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: colors.badge,
  },
  rewardTagText: {
    fontFamily: fonts.body,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    color: colors.text,
  },
});
