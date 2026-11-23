// 모은 물건 한 줄. 방 벽 색 상자 위 지금 단계 그림, 습관 이름, 키운 날 수, 상태와 오른쪽 버튼·표시
import {
  ROOM_ITEM_KINDS,
  ROOM_WALL,
  itemStage,
  roomItem,
} from '@starlit-days/pixel-art';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { CollectedItem } from '@starlit-days/shared';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';
import { growthLabel } from './item-labels';

// 칸 하나 2dp로 그리고, 상자는 가장 큰 물건 그림에 맞춰 모든 줄이 같은 크기다
const CELL = 2;
const PAD = 4;
const ARTS = ROOM_ITEM_KINDS.map((kind) => roomItem(kind, 4));
const BOX_W = Math.max(...ARTS.map((grid) => grid[0].length)) * CELL + 2 * PAD;
const BOX_H = Math.max(...ARTS.map((grid) => grid.length)) * CELL + 2 * PAD;

type Props = {
  item: CollectedItem;
  // 키운 날 수 아래에 강조색으로 보일 상태(「방에 있어요」)
  status?: string;
  // 오른쪽에 둘 버튼이나 표시
  trailing?: ReactNode;
};

export function ItemRow({ item, status, trailing }: Props) {
  const grid = useMemo(
    () => roomItem(item.kind, itemStage(item.days)),
    [item.kind, item.days],
  );
  const growth = growthLabel(item.days);
  return (
    <View style={local.row}>
      <View style={local.box}>
        <PixelArt grid={grid} cell={CELL} />
      </View>
      <View style={local.text}>
        <Text style={local.title} numberOfLines={2}>
          {item.title}
        </Text>
        {/* 괄호 안은 한 덩어리로 넘겨서, 줄이 좁으면 괄호째 다음 줄로 간다 */}
        <View
          style={local.growth}
          accessible
          accessibilityLabel={growth.join('')}
        >
          {growth.map((part) => (
            <Text key={part} style={local.note}>
              {part}
            </Text>
          ))}
        </View>
        {item.deleted && <Text style={local.deleted}>지운 습관</Text>}
        {status && <Text style={local.status}>{status}</Text>}
      </View>
      {trailing}
    </View>
  );
}

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // 방 벽 색 위에 그려 방에 놓인 모습과 같게 보인다
  box: {
    width: BOX_W,
    height: BOX_H,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: PAD,
    borderRadius: 10,
    backgroundColor: ROOM_WALL,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
  },
  growth: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  // 지운 습관은 버릴 수 있는 물건이라 「버리기」와 같은 빨간 글자로 눈에 띄게 보인다
  deleted: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.danger,
  },
  status: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.accent,
  },
});
