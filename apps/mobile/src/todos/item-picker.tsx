// 반복 할 일로 키울 물건(화분·액자·책장·운동화·편지함)을 다 자란 모습으로 보여 주고 하나를 고르는 칸
import {
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  ROOM_WALL,
  roomItem,
  type RoomItemKind,
} from '@starlit-days/pixel-art';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PixelArt, fitCell } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';

// 다 자란 모습(마지막 단계)을 모두 같은 칸 크기로 그려서 방에서의 크기 차이가 그대로 보인다
const ARTS = ROOM_ITEM_KINDS.map((kind) => ({ kind, grid: roomItem(kind, 4) }));
const ART_W = Math.max(...ARTS.map(({ grid }) => grid[0].length));
const ART_H = Math.max(...ARTS.map(({ grid }) => grid.length));
const GAP = 8;
// 칸 테두리(2)와 그림 상자 양옆 여백(4)
const TILE_INSET = 2 + 4;
const ART_PAD = 6;
const MAX_CELL = 3;

type Props = {
  value: RoomItemKind | null;
  onChange: (kind: RoomItemKind) => void;
  // 재기 전에 쓸 줄 폭(dp)
  estimatedWidth: number;
};

export function ItemPicker({ value, onChange, estimatedWidth }: Props) {
  const [rowWidth, setRowWidth] = useState(estimatedWidth);
  // 소수점 둘째 자리 아래를 버려 칸 폭의 합이 줄 폭을 넘지 않게 한다
  const tileWidth =
    Math.floor(((rowWidth - GAP * (ARTS.length - 1)) / ARTS.length) * 100) /
    100;
  const cell = fitCell(tileWidth - 2 * TILE_INSET, ART_W, MAX_CELL);
  return (
    <View
      style={local.row}
      accessibilityRole="radiogroup"
      accessibilityLabel="키울 물건"
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
    >
      {ARTS.map(({ kind, grid }) => (
        <Pressable
          key={kind}
          accessibilityRole="radio"
          accessibilityLabel={ROOM_ITEM_NAMES[kind]}
          aria-checked={value === kind}
          onPress={() => onChange(kind)}
          style={[
            local.tile,
            { width: tileWidth },
            value === kind && local.selected,
          ]}
        >
          {/* 방 벽 색 위에 그려 방에 놓인 모습과 같게 보인다. 이름은 그 아래 어두운 칸에 둔다 */}
          <View style={[local.art, { height: ART_H * cell + 2 * ART_PAD }]}>
            <PixelArt grid={grid} cell={cell} />
          </View>
          <Text style={local.name}>{ROOM_ITEM_NAMES[kind]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  // 고르지 않은 칸도 같은 굵기의 투명 테두리를 둬서 고를 때 크기가 바뀌지 않게 한다
  tile: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.accent,
  },
  art: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: ART_PAD,
    borderRadius: 10,
    backgroundColor: ROOM_WALL,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
});
