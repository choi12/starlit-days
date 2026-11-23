// 꾸미기 상태에서 방의 칸을 눌렀을 때 그 칸에 놓을 물건을 고르는 창. 놓인 칸이면 비워 둘 수도 있다
import type { RoomItemKind } from '@starlit-days/pixel-art';
import { Pressable, StyleSheet } from 'react-native';
import type { CollectedItem } from '@starlit-days/shared';
import { Sheet } from '../ui/sheet';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { slotLabel } from './item-labels';
import { ItemRow } from './item-row';

export type SlotTarget = { kind: RoomItemKind; slot: number };

type Props = {
  // 누른 칸. 없으면 창을 닫는다
  target: SlotTarget | null;
  // 모은 물건. 받기 전이면 null
  items: readonly CollectedItem[] | null;
  busy: boolean;
  error: string | null;
  // slot이 null이면 뺀다
  onPlace: (item: CollectedItem, slot: number | null) => void;
  onClose: () => void;
};

export function SlotSheet({
  target,
  items,
  busy,
  error,
  onPlace,
  onClose,
}: Props) {
  if (!target) return null;
  const { kind, slot } = target;
  const choices = items?.filter((item) => item.kind === kind) ?? [];
  const occupant = choices.find((item) => item.slot === slot);
  return (
    <Sheet visible title={slotLabel(kind, slot)} onClose={onClose}>
      {items === null && !error && (
        <Text style={styles.note}>불러오는 중이에요.</Text>
      )}
      {items && choices.length === 0 && (
        <Text style={styles.note}>
          아직 이 칸에 놓을 물건이 없어요. 반복 할 일을 만들 때 키울 물건으로
          고르면 여기에 놓을 수 있어요.
        </Text>
      )}
      {choices.map((item) => {
        const here = item.slot === slot;
        // 같은 종류의 다른 칸에 놓인 물건을 고르면 두 칸이 자리를 바꾼다
        const where = here
          ? '이 칸'
          : item.slot === null
            ? null
            : slotLabel(kind, item.slot);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={where ? `${item.title}, ${where}` : item.title}
            aria-selected={here}
            aria-disabled={busy || here}
            disabled={busy || here}
            onPress={() => onPlace(item, slot)}
            style={[local.choice, here && local.here]}
          >
            <ItemRow
              item={item}
              trailing={where && <Text style={local.where}>{where}</Text>}
            />
          </Pressable>
        );
      })}
      {occupant && (
        <Pressable
          accessibilityRole="button"
          aria-disabled={busy}
          disabled={busy}
          onPress={() => onPlace(occupant, null)}
          style={({ pressed }) => [
            styles.quietButton,
            busy && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.quietButtonText}>비워 두기</Text>
        </Pressable>
      )}
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </Sheet>
  );
}

const local = StyleSheet.create({
  // 고르지 않은 줄도 같은 굵기의 투명 테두리를 둬서 크기가 바뀌지 않게 한다
  choice: {
    padding: 10,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  here: {
    borderColor: colors.accent,
  },
  where: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.accent,
  },
});
