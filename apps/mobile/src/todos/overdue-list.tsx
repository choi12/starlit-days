// 할 일 탭의 「지난 할 일」 카드. 오늘 전 날짜인데 끝내지 않은 한 번짜리 할 일을 모두 오늘로, 하나씩 오늘로·다른 날로·지우기로 정리한다
import type { TodoView } from '@starlit-days/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { shortDateLabel } from './dates';

type Props = {
  overdue: TodoView[];
  // 정리 중이면 모든 버튼을 막는다
  busy: boolean;
  onMoveAll: () => void;
  onMoveToday: (todo: TodoView) => void;
  onEdit: (todo: TodoView) => void;
  onRemove: (todo: TodoView) => void;
};

export function OverdueList({
  overdue,
  busy,
  onMoveAll,
  onMoveToday,
  onEdit,
  onRemove,
}: Props) {
  const button = ({ pressed }: { pressed: boolean }) => [
    styles.smallButton,
    busy && styles.disabled,
    pressed && styles.smallPressed,
  ];
  return (
    <View style={local.overdue}>
      <View style={local.overdueHeader}>
        <Text style={local.overdueTitle} accessibilityRole="header">
          지난 할 일 {overdue.length}개
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onMoveAll}
          style={button}
        >
          <Text style={styles.smallButtonText}>모두 오늘로</Text>
        </Pressable>
      </View>
      {overdue.map((todo) => (
        <View key={todo.id} style={local.overdueItem}>
          <Text style={local.todoTitle}>{todo.title}</Text>
          <Text style={styles.note}>{shortDateLabel(todo.date)}</Text>
          <View style={local.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${todo.title} 오늘로`}
              disabled={busy}
              onPress={() => onMoveToday(todo)}
              style={button}
            >
              <Text style={styles.smallButtonText}>오늘로</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${todo.title} 다른 날로`}
              disabled={busy}
              onPress={() => onEdit(todo)}
              style={button}
            >
              <Text style={styles.smallButtonText}>다른 날로</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${todo.title} 지우기`}
              disabled={busy}
              onPress={() => onRemove(todo)}
              style={button}
            >
              <Text style={[styles.smallButtonText, { color: colors.danger }]}>
                지우기
              </Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const local = StyleSheet.create({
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
  todoTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.ink,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
});
