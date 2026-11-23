// 꾸미기 상태에서 방의 물건 칸마다 점선 테두리를 두르고 누르는 자리를 얹는다
import {
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  slotOutline,
  type PlacedItem,
} from '@starlit-days/pixel-art';
import { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { CollectedItem } from '@starlit-days/shared';
import { PixelArt } from '../ui/pixel-art';
import { slotLabel } from './item-labels';
import type { SceneFit } from './scene';
import type { SlotTarget } from './slot-sheet';

// 누르는 자리의 가장 작은 폭·높이(dp). 칸이 작으면 테두리 밖까지 눌린다
const MIN_TARGET = 44;

type Props = SceneFit & {
  // 방 응답의 놓인 물건(모은 물건을 받기 전에도 빈 칸을 가린다)
  placed: readonly PlacedItem[];
  // 모은 물건. 받으면 화면 읽기 이름에 놓인 습관 이름을 넣는다
  items: readonly CollectedItem[] | null;
  onPress: (target: SlotTarget) => void;
};

export function SlotTargets({
  cell,
  layout,
  left,
  placed,
  items,
  onPress,
}: Props) {
  const slots = useMemo(
    () =>
      ROOM_ITEM_KINDS.flatMap((kind) =>
        layout.slots[kind].map((rect, slot) => ({
          kind,
          slot,
          rect,
          outline: slotOutline(rect.w, rect.h),
        })),
      ),
    [layout],
  );
  return slots.map(({ kind, slot, rect, outline }) => {
    const width = (rect.w + 2) * cell;
    const height = (rect.h + 2) * cell;
    const filled = placed.some(
      (item) => item.kind === kind && item.slot === slot,
    );
    const title = items?.find(
      (item) => item.kind === kind && item.slot === slot,
    )?.title;
    const name = title ?? (filled ? ROOM_ITEM_NAMES[kind] : '빈 칸');
    const slopX = Math.max(0, (MIN_TARGET - width) / 2);
    const slopY = Math.max(0, (MIN_TARGET - height) / 2);
    return (
      <Pressable
        key={`${kind}-${slot}`}
        testID={`slot-${kind}-${slot}`}
        accessibilityRole="button"
        accessibilityLabel={`${slotLabel(kind, slot)}, ${name}`}
        hitSlop={{ left: slopX, right: slopX, top: slopY, bottom: slopY }}
        onPress={() => onPress({ kind, slot })}
        style={[
          local.target,
          { left: left + (rect.x - 1) * cell, top: (rect.y - 1) * cell },
          !filled && local.empty,
        ]}
      >
        <PixelArt grid={outline} cell={cell} />
      </Pressable>
    );
  });
}

const local = StyleSheet.create({
  target: {
    position: 'absolute',
  },
  // 빈 칸은 놓을 자리가 보이게 밝게 덮는다
  empty: {
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
});
