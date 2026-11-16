// 모은 물건의 끝낸 날 수·자람 글자, 방 칸 이름, 그 종류의 빈 칸을 정한다
import {
  ITEM_STAGE_DAYS,
  ROOM_ITEM_NAMES,
  ROOM_ITEM_SLOTS,
  itemStage,
  type RoomItemKind,
} from '@starlit-days/pixel-art';
import type { CollectedItem } from './api';

// 「끝낸 날 15일 · 15일 더 하면 자라요」. 마지막 단계면 「끝낸 날 30일 · 다 자랐어요」
export function growthLabel(days: number): string {
  const stage = itemStage(days);
  const rest =
    stage === 4
      ? '다 자랐어요'
      : `${ITEM_STAGE_DAYS[stage + 1] - days}일 더 하면 자라요`;
  return `끝낸 날 ${days}일 · ${rest}`;
}

// 칸이 둘 이상인 종류만 번호를 붙인다(「화분 칸 1」, 「액자 칸」)
export function slotLabel(kind: RoomItemKind, slot: number): string {
  const name = `${ROOM_ITEM_NAMES[kind]} 칸`;
  return ROOM_ITEM_SLOTS[kind] > 1 ? `${name} ${slot + 1}` : name;
}

// 그 종류에서 비어 있는 앞 칸. 다 찼으면 null
export function freeSlot(
  kind: RoomItemKind,
  items: readonly CollectedItem[],
): number | null {
  for (let slot = 0; slot < ROOM_ITEM_SLOTS[kind]; slot++) {
    if (!items.some((item) => item.kind === kind && item.slot === slot)) {
      return slot;
    }
  }
  return null;
}
