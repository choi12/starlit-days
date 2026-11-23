// 할 일 탭 맨 위 진행 카드. 그날 할 일마다 도트 별 하나(10개를 넘으면 10칸에 나눠 채운다)와 끝낸 수. 할 일이 없어도 별 줄 높이를 둔다
import { spark } from '@starlit-days/pixel-art';
import { StyleSheet, View } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';

const STAR_ON = spark(5);
const STAR_OFF = STAR_ON.map((row) =>
  row.map((c) => (c ? colors.dimStar : null)),
);

export function Progress({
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

const local = StyleSheet.create({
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
});
