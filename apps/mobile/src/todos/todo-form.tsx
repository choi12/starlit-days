// 할 일 만들기·고치기 화면이 같이 쓰는 입력 칸(제목, 한 번·매일·매주와 요일, 날짜)과 저장·지우기
import type { RoomItemKind } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TodoView } from '@starlit-days/shared';
import { ApiError, isUnauthenticated } from '../auth/api';
import { errorMessage } from '../auth/messages';
import { confirm } from '../ui/confirm';
import { useFrameDimensions } from '../ui/frame';
import { showToast } from '../ui/dialog';
import { BackButton } from '../ui/back-button';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { Calendar } from './calendar';
import { ALL_WEEKDAYS, isoWeekday, WEEKDAY_NAMES } from './dates';
import { ItemPicker } from './item-picker';
import { useCreateTodo, useDeleteTodo, useUpdateTodo } from './queries';

// 서버 todos.title 칸 길이. 이모지 하나를 한 글자로 센다
const MAX_TITLE_LENGTH = 100;
// 넓은 웹 화면에서 입력 칸이 늘어나지 않게 둔 폭과 양옆 여백(dp)
const MAX_WIDTH = 640;
const SIDE_PADDING = 24;

type Kind = 'once' | 'daily' | 'weekly';

const KINDS: { key: Kind; label: string }[] = [
  { key: 'once', label: '한 번' },
  { key: 'daily', label: '매일' },
  { key: 'weekly', label: '매주' },
];

function kindOf(todo: TodoView): Kind {
  if (todo.weekdays === null) return 'once';
  return todo.weekdays.length === ALL_WEEKDAYS.length ? 'daily' : 'weekly';
}

function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'past-date') {
    return '지난 날짜예요. 날짜를 다시 골라 주세요.';
  }
  if (error instanceof ApiError && error.code === 'completed') {
    return '끝낸 할 일은 날짜를 바꿀 수 없어요.';
  }
  return errorMessage(error);
}

type Props = {
  // 서버가 센 회원의 오늘. 한 번짜리 날짜는 오늘부터 고른다
  today: string;
  // null이면 새 할 일이다
  todo: TodoView | null;
};

export function TodoForm({ today, todo }: Props) {
  // 저장하면 할 일 목록(탭 배지의 오늘 포함)을 다시 받는다
  const create = useCreateTodo();
  const update = useUpdateTodo();
  const remove = useDeleteTodo();
  const insets = useSafeAreaInsets();
  const window = useFrameDimensions();
  const [title, setTitle] = useState(todo?.title ?? '');
  const [kind, setKind] = useState<Kind>(todo ? kindOf(todo) : 'once');
  // 매주는 처음에 오늘 요일을 골라 둔다
  const [weekdays, setWeekdays] = useState<number[]>(
    todo?.weekdays && kindOf(todo) === 'weekly'
      ? todo.weekdays
      : [isoWeekday(today)],
  );
  const [date, setDate] = useState(todo?.date ?? today);
  // 처음 값은 없다. 물건을 고르기 전에 만든 반복 할 일도 비어 있어서 골라야 저장된다
  const [item, setItem] = useState<RoomItemKind | null>(todo?.item ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const once = kind === 'once';
  // 끝낸 한 번짜리는 날짜를 바꾸지 않는다(끝낸 기록의 날짜가 할 일의 날짜다)
  const dateLocked = todo?.weekdays === null && todo.done;

  function toggleWeekday(day: number) {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  }

  async function onSave() {
    const trimmed = title.trim();
    if (!trimmed) {
      setError('할 일을 적어 주세요.');
      return;
    }
    if ([...trimmed].length > MAX_TITLE_LENGTH) {
      setError(`할 일은 ${MAX_TITLE_LENGTH}자까지 적을 수 있어요.`);
      return;
    }
    if (kind === 'weekly' && weekdays.length === 0) {
      setError('요일을 하나 이상 골라 주세요.');
      return;
    }
    if (!once && !item) {
      setError('키울 물건을 골라 주세요.');
      return;
    }
    const fields = once
      ? { title: trimmed, date }
      : {
          title: trimmed,
          weekdays: kind === 'daily' ? ALL_WEEKDAYS : weekdays,
          item: item!,
        };
    setBusy(true);
    setError(null);
    try {
      if (todo) await update.mutateAsync({ id: todo.id, changes: fields });
      else await create.mutateAsync(fields);
      router.back();
      showToast(todo ? '할 일을 고쳤어요.' : '할 일을 더했어요.');
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(saveErrorMessage(caught));
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!todo) return;
    const ok = await confirm(
      '할 일을 지울까요?',
      '지운 할 일은 목록에서 사라져요.',
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await remove.mutateAsync(todo.id);
      router.back();
      showToast('할 일을 지웠어요.');
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={local.scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        local.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <BackButton />
      <Text style={styles.title} accessibilityRole="header">
        {todo ? '할 일 고치기' : '할 일 더하기'}
      </Text>

      <TextInput
        accessibilityLabel="할 일"
        value={title}
        onChangeText={setTitle}
        placeholder="예: 물 마시기"
        placeholderTextColor={colors.muted}
        autoFocus={!todo}
        returnKeyType="done"
        style={local.input}
      />

      <View
        style={local.options}
        accessibilityRole="radiogroup"
        accessibilityLabel="반복"
      >
        {KINDS.map(({ key, label }) => {
          // 한 번 ↔ 반복은 만든 뒤 바꾸지 않는다. 매일 ↔ 매주는 요일만 달라서 바꿀 수 있다
          const off = !!todo && (key === 'once') !== (todo.weekdays === null);
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              aria-checked={kind === key}
              aria-disabled={off}
              disabled={off}
              onPress={() => setKind(key)}
              style={[
                local.option,
                kind === key && local.selected,
                off && styles.disabled,
              ]}
            >
              <Text style={local.optionText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {todo && (
        <Text style={styles.note}>
          한 번짜리와 반복은 만든 뒤 바꿀 수 없어요. 지우고 새로 만들어 주세요.
        </Text>
      )}

      {kind === 'weekly' && (
        <View style={local.weekdays}>
          {ALL_WEEKDAYS.map((day) => {
            const on = weekdays.includes(day);
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityLabel={`${WEEKDAY_NAMES[day - 1]}요일`}
                aria-checked={on}
                onPress={() => toggleWeekday(day)}
                style={[local.weekday, on && local.selected]}
              >
                <Text style={local.optionText}>{WEEKDAY_NAMES[day - 1]}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!once && !todo && <Text style={styles.note}>오늘부터 시작해요.</Text>}

      {!once && (
        <>
          <Text style={local.label}>키울 물건</Text>
          <ItemPicker
            value={item}
            onChange={setItem}
            estimatedWidth={
              Math.min(window.width, MAX_WIDTH) - 2 * SIDE_PADDING
            }
          />
          <Text style={styles.note}>
            할 일을 그날 끝낸 날이 쌓이면 내 방에 놓인 물건이 자라요.
          </Text>
        </>
      )}

      {once && (
        <>
          <Calendar
            value={date}
            min={today}
            onChange={setDate}
            disabled={dateLocked}
          />
          {dateLocked && (
            <Text style={styles.note}>끝낸 할 일은 날짜를 바꿀 수 없어요.</Text>
          )}
        </>
      )}

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={onSave}
        style={({ pressed }) => [
          styles.button,
          busy && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.buttonText}>{todo ? '저장하기' : '더하기'}</Text>
      </Pressable>
      {todo && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onDelete}
          style={({ pressed }) => [
            styles.quietButton,
            busy && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.quietButtonText, { color: colors.danger }]}>
            지우기
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    paddingHorizontal: SIDE_PADDING,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // 고르지 않은 칸도 같은 굵기의 투명 테두리를 둬서 고를 때 크기가 바뀌지 않게 한다
  option: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.accent,
  },
  optionText: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  weekdays: {
    flexDirection: 'row',
    gap: 4,
  },
  weekday: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
});
