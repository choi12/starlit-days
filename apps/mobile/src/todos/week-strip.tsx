// 홈의 날짜 줄. 고른 날이 든 주를 월요일부터 보이고, 날을 누르거나 앞뒤 주·오늘로 옮긴다
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts } from '../ui/styles';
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
              style={local.todayButton}
            >
              <Text style={local.todayButtonText}>오늘</Text>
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
  todayButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  todayButtonText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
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
    textDecorationLine: 'underline',
  },
  selectedText: {
    color: colors.onAccent,
    fontWeight: '700',
  },
});
