// 할 일 탭의 스프링 노트 한 장. 위 고리, 마스킹테이프 날짜, 가는 줄 위 남은 할 일, 아래 끝낸 일. 할 일이 없으면 펫과 안내를 둔다
import { pet, type PetKind } from '@starlit-days/pixel-art';
import type { TodoDay, TodoView } from '@starlit-days/shared';
import { StyleSheet, View } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';
import { dateLabel } from './dates';
import { TodoLine } from './todo-line';

// 노트 위 스프링 고리(4×6칸)와 그 개수
const RING = ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.'].map((row) =>
  [...row].map((c) => (c === '#' ? colors.ring : null)),
);
const RING_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];

type Props = {
  day: TodoDay;
  // 할 일이 없을 때 그리는 내 펫
  kind: PetKind | undefined;
  onToggle: (todo: TodoView) => void;
  onEdit: (todo: TodoView) => void;
};

export function TodoPage({ day, kind, onToggle, onEdit }: Props) {
  const isToday = day.date === day.today;
  // 앞으로 올 날은 그날이 되어야 체크한다
  const canCheck = day.date <= day.today;
  // 오늘이나 앞으로 올 날이면 그날 체크로 보상(별·물건 자라기)을 받는다
  const rewarding = day.date >= day.today;
  const remaining = day.todos.filter((todo) => !todo.done);
  const finished = day.todos.filter((todo) => todo.done);
  const line = (todo: TodoView) => (
    <TodoLine
      key={todo.id}
      todo={todo}
      canCheck={canCheck}
      rewarding={rewarding}
      onToggle={() => onToggle(todo)}
      onEdit={() => onEdit(todo)}
    />
  );

  return (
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
              {isToday ? '오늘 할 일이 없어요.' : '이날 할 일이 없어요.'}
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
  );
}

const local = StyleSheet.create({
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
  doneTitle: {
    marginTop: 16,
    marginBottom: 2,
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '700',
    color: colors.inkMuted,
  },
});
