// 할 일 화면의 날짜 줄. 고른 날이 든 주를 월요일부터 보이고, 날을 누르거나 앞뒤 주로 옮긴다.
// 다른 날을 보고 있으면 「오늘 보기」 버튼으로 오늘로 돌아온다(「오늘」만 적으면 무엇인지 알기 어려웠다)
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import {
  addDays,
  ALL_WEEKDAYS,
  dateLabel,
  monthLabel,
  mondayOf,
  WEEKDAY_NAMES,
} from './dates';

type Props = {
  date: string;
  today: string;
  onSelect: (date: string) => void;
};

export function WeekStrip({ date, today, onSelect }: Props) {
  const monday = mondayOf(date);
  const days = ALL_WEEKDAYS.map((day) => addDays(monday, day - 1));

  return (
    <View style={local.strip}>
      <View style={local.header}>
        <Text style={local.month}>{monthLabel(date.slice(0, 7))}</Text>
        <View style={local.moves}>
          {date !== today && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onSelect(today)}
              style={({ pressed }) => [
                styles.smallButton,
                local.todayButton,
                pressed && styles.smallPressed,
              ]}
            >
              <Text style={styles.smallButtonText}>오늘 보기</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="지난주"
            onPress={() => onSelect(addDays(date, -7))}
            style={local.arrow}
          >
            <Text style={local.arrowText}>‹</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다음 주"
            onPress={() => onSelect(addDays(date, 7))}
            style={local.arrow}
          >
            <Text style={local.arrowText}>›</Text>
          </Pressable>
        </View>
      </View>
      <View
        style={local.days}
        accessibilityRole="radiogroup"
        accessibilityLabel="날짜"
      >
        {days.map((day, index) => {
          const selected = day === date;
          return (
            <Pressable
              key={day}
              accessibilityRole="radio"
              accessibilityLabel={`${dateLabel(day)}${day === today ? ', 오늘' : ''}`}
              aria-checked={selected}
              onPress={() => onSelect(day)}
              style={[local.day, selected && local.selected]}
            >
              <Text style={[local.weekday, selected && local.selectedText]}>
                {WEEKDAY_NAMES[index]}
              </Text>
              <Text
                style={[
                  local.number,
                  day === today && local.today,
                  selected && local.selectedText,
                ]}
              >
                {Number(day.slice(8))}
              </Text>
              {/* 오늘은 숫자 아래 작은 점으로 알린다(고른 날은 노랑 바탕) */}
              <View
                style={[
                  local.todayDot,
                  day === today && local.todayDotOn,
                  day === today && selected && local.todayDotSelected,
                ]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  strip: {
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  month: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  moves: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  // 화살표 사이에 끼지 않게 오른쪽에 조금 띄운다
  todayButton: {
    marginRight: 4,
  },
  arrow: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {
    fontFamily: fonts.body,
    fontSize: 24,
    color: colors.text,
  },
  days: {
    flexDirection: 'row',
    gap: 4,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  selected: {
    backgroundColor: colors.accent,
  },
  weekday: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  number: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  // 오늘은 고르지 않았을 때도 굵게 보인다
  today: {
    fontWeight: '700',
  },
  // 오늘 점 자리. 다른 날도 같은 높이를 둬서 칸 높이가 같다
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  todayDotOn: {
    backgroundColor: colors.accent,
  },
  todayDotSelected: {
    backgroundColor: colors.onAccent,
  },
  selectedText: {
    color: colors.onAccent,
    fontWeight: '700',
  },
});
