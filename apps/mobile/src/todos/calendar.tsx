// 할 일 날짜를 고르는 달력. 월요일부터이고 min 전 날은 고를 수 없다. 새 의존성 없이 세 플랫폼에서 같게 보이게 직접 그린다
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';
import {
  addMonths,
  dateLabel,
  monthLabel,
  monthWeeks,
  WEEKDAY_NAMES,
} from './dates';

type Props = {
  value: string;
  min: string;
  onChange: (date: string) => void;
  // 끝낸 한 번짜리처럼 날짜를 바꿀 수 없을 때. 고른 날만 보인다
  disabled?: boolean;
};

export function Calendar({ value, min, onChange, disabled = false }: Props) {
  const [month, setMonth] = useState(value.slice(0, 7));
  // 고를 수 있는 날이 없는 지난달로는 가지 않는다
  const canGoBack = !disabled && month > min.slice(0, 7);

  return (
    <View style={local.calendar}>
      <View style={local.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="지난달"
          aria-disabled={!canGoBack}
          disabled={!canGoBack}
          onPress={() => setMonth(addMonths(month, -1))}
          style={[local.arrow, !canGoBack && local.hidden]}
        >
          <Text style={local.arrowText}>‹</Text>
        </Pressable>
        <Text style={local.month}>{monthLabel(month)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다음 달"
          aria-disabled={disabled}
          disabled={disabled}
          onPress={() => setMonth(addMonths(month, 1))}
          style={[local.arrow, disabled && local.hidden]}
        >
          <Text style={local.arrowText}>›</Text>
        </Pressable>
      </View>
      <View style={local.row}>
        {WEEKDAY_NAMES.map((name) => (
          <Text key={name} style={local.weekday}>
            {name}
          </Text>
        ))}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="날짜">
        {monthWeeks(month).map((week) => (
          <View key={week.find(Boolean)} style={local.row}>
            {week.map((date, index) => {
              if (date === null) return <View key={index} style={local.cell} />;
              const off = disabled || date < min;
              const selected = date === value;
              return (
                <Pressable
                  key={date}
                  accessibilityRole="radio"
                  accessibilityLabel={dateLabel(date)}
                  aria-checked={selected}
                  aria-disabled={off}
                  disabled={off}
                  onPress={() => onChange(date)}
                  style={[local.cell, selected && local.selected]}
                >
                  <Text
                    style={[
                      local.day,
                      off && local.off,
                      selected && local.selectedText,
                    ]}
                  >
                    {Number(date.slice(8))}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  calendar: {
    gap: 4,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  // 자리는 남겨 달 이름이 가운데에서 움직이지 않게 한다
  hidden: {
    opacity: 0,
  },
  month: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 24,
    color: colors.muted,
  },
  cell: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  selected: {
    backgroundColor: colors.accent,
  },
  day: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.text,
  },
  off: {
    color: colors.muted,
    opacity: 0.5,
  },
  selectedText: {
    color: colors.onAccent,
    fontWeight: '700',
    opacity: 1,
  },
});
