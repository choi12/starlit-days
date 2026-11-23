// 「모은 물건」 화면. 반복 할 일로 키운 물건을 종류별로 보여 주고, 방의 칸에 놓기·빼기·바꾸기와 지운 습관의 물건 버리기를 한다
import {
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  ROOM_ITEM_SLOTS,
} from '@starlit-days/pixel-art';
import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CollectedItem } from '@starlit-days/shared';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import * as api from '../room/api';
import { freeSlot, slotLabel } from '../room/item-labels';
import { ItemRow } from '../room/item-row';
import { Sheet } from '../ui/sheet';
import { BackButton } from '../ui/back-button';
import { confirm } from '../ui/confirm';
import { showToast } from '../ui/dialog';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

// 물건 줄의 버튼. 놓였으면 빼기, 그 종류에 빈 칸이 있으면 앞 빈 칸에 놓기, 다 찼으면 바꾸기다.
// 칸이 하나인 종류는 바로 그 칸과 바꾸고, 둘 이상이면(choose) 어느 칸과 바꿀지 창에서 고른다.
// 방에 넣는 버튼(놓기·바꾸기)은 채운 버튼으로, 빼기는 테두리만 있는 버튼으로 그려 구분한다
type Move = { label: string; slot: number | null | 'choose' };

function moveOf(item: CollectedItem, all: readonly CollectedItem[]): Move {
  if (item.slot !== null) return { label: '빼기', slot: null };
  const free = freeSlot(item.kind, all);
  if (free !== null) return { label: '놓기', slot: free };
  return {
    label: '바꾸기',
    slot: ROOM_ITEM_SLOTS[item.kind] === 1 ? 0 : 'choose',
  };
}

export default function ItemsScreen() {
  const { withSession } = useAuth();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [items, setItems] = useState<CollectedItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 서버에 보내는 중인 물건. 그 줄의 버튼만 흐리게 하고, 끝날 때까지 다른 버튼도 받지 않는다
  const [pending, setPending] = useState<number | null>(null);
  // 칸이 둘 이상인데 다 찬 종류에서 「바꾸기」를 누른 물건. 어느 칸과 바꿀지 창에서 고른다
  const [swapping, setSwapping] = useState<CollectedItem | null>(null);
  // 늦게 온 앞 응답을 버린다
  const latest = useRef(0);

  function load(): Promise<void> {
    const request = ++latest.current;
    return withSession(api.fetchItems).then(
      (next) => {
        if (request !== latest.current) return;
        setItems(next);
        setError(null);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (request === latest.current && !isUnauthenticated(caught)) {
          setError(errorMessage(caught));
        }
      },
    );
  }

  const loadItems = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    if (focused) loadItems();
  }, [focused]);

  // slot이 null이면 뺀다. 그 칸에 다른 물건이 있으면 서버가 맞바꾼다
  async function place(item: CollectedItem, slot: number | null) {
    setPending(item.id);
    setError(null);
    setSwapping(null);
    try {
      await withSession((token) => api.placeItem(token, item.id, slot));
      await load();
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    } finally {
      setPending(null);
    }
  }

  // 지운 습관의 물건을 확인 창을 거쳐 버린다
  async function discard(item: CollectedItem) {
    const ok = await confirm(
      '물건을 버릴까요?',
      '버린 물건은 되돌릴 수 없어요. 받은 별은 그대로예요.',
      '버리기',
      item.title,
    );
    if (!ok) return;
    setPending(item.id);
    setError(null);
    try {
      await withSession((token) => api.discardItem(token, item.id));
      await load();
      showToast('물건을 버렸어요.');
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    } finally {
      setPending(null);
    }
  }

  const kinds = ROOM_ITEM_KINDS.filter((kind) =>
    items?.some((item) => item.kind === kind),
  );

  return (
    <ScrollView
      style={local.scroll}
      contentContainerStyle={[
        local.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <BackButton />
      <Text style={styles.title} accessibilityRole="header">
        모은 물건
      </Text>
      <Text style={styles.note}>
        반복 할 일로 키운 물건이에요. 방의 칸에 놓거나 빼고, 놓인 물건과 바꿀 수
        있어요. 지운 습관의 물건은 버릴 수 있어요.
      </Text>

      {items?.length === 0 && (
        <Text style={styles.body}>
          아직 모은 물건이 없어요. 반복 할 일을 만들 때 키울 물건을 고르면
          여기에 모여요.
        </Text>
      )}

      {items &&
        kinds.map((kind) => {
          const group = items.filter((item) => item.kind === kind);
          const placed = group.filter((item) => item.slot !== null).length;
          return (
            <View key={kind} style={local.group}>
              <Text style={local.heading} accessibilityRole="header">
                {`${ROOM_ITEM_NAMES[kind]} · 방에 ${placed}/${ROOM_ITEM_SLOTS[kind]}칸`}
              </Text>
              {group.map((item) => {
                const { label, slot } = moveOf(item, items);
                const inRoom = item.slot !== null;
                return (
                  <View
                    key={item.id}
                    style={[local.card, inRoom && local.inRoom]}
                  >
                    <ItemRow
                      item={item}
                      status={inRoom ? '방에 있어요' : undefined}
                      trailing={
                        <View style={local.actions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${item.title} ${label}`}
                            aria-disabled={pending !== null}
                            disabled={pending !== null}
                            onPress={() =>
                              slot === 'choose'
                                ? setSwapping(item)
                                : void place(item, slot)
                            }
                            style={({ pressed }) => [
                              styles.smallButton,
                              local.actionButton,
                              !inRoom && local.fill,
                              pending === item.id && styles.disabled,
                              pressed && styles.smallPressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.smallButtonText,
                                !inRoom && local.fillText,
                              ]}
                            >
                              {label}
                            </Text>
                          </Pressable>
                          {item.deleted && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${item.title} 버리기`}
                              aria-disabled={pending !== null}
                              disabled={pending !== null}
                              onPress={() => void discard(item)}
                              style={({ pressed }) => [
                                styles.smallButton,
                                local.actionButton,
                                pending === item.id && styles.disabled,
                                pressed && styles.smallPressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.smallButtonText,
                                  { color: colors.danger },
                                ]}
                              >
                                버리기
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      }
                    />
                  </View>
                );
              })}
            </View>
          );
        })}

      {error && (
        <View style={local.group}>
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
          {!items && (
            <Pressable
              accessibilityRole="button"
              onPress={load}
              style={({ pressed }) => [
                styles.quietButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.quietButtonText}>다시 불러오기</Text>
            </Pressable>
          )}
        </View>
      )}

      <Sheet
        visible={swapping !== null}
        title="어느 칸의 물건과 바꿀까요?"
        onClose={() => setSwapping(null)}
      >
        {swapping &&
          Array.from({ length: ROOM_ITEM_SLOTS[swapping.kind] }, (_, slot) => {
            const name = slotLabel(swapping.kind, slot);
            const occupant = items?.find(
              (item) => item.kind === swapping.kind && item.slot === slot,
            );
            return (
              <Pressable
                key={slot}
                accessibilityRole="button"
                accessibilityLabel={
                  occupant ? `${name}, ${occupant.title}` : name
                }
                aria-disabled={pending !== null}
                disabled={pending !== null}
                onPress={() => void place(swapping, slot)}
                style={local.card}
              >
                {occupant ? (
                  <ItemRow
                    item={occupant}
                    trailing={<Text style={local.slotName}>{name}</Text>}
                  />
                ) : (
                  <Text style={local.slotName}>{name}</Text>
                )}
              </Pressable>
            );
          })}
      </Sheet>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 넓은 웹 화면에서도 목록이 한 줄로 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 16,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  group: {
    gap: 8,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
  },
  // 방에 놓인 줄만 노란 테두리를 보이고, 다른 줄도 같은 굵기의 투명 테두리를 둬서 크기가 같다
  card: {
    padding: 10,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  inRoom: {
    borderColor: colors.accent,
  },
  // 오른쪽 버튼들. 지운 습관이면 아래에 「버리기」를 둔다
  actions: {
    gap: 6,
    alignItems: 'stretch',
  },
  // 버튼이 둘이면 넓은 쪽에 폭을 맞추므로 글자를 가운데에 둔다
  actionButton: {
    alignItems: 'center',
  },
  // 방에 넣는 버튼(놓기·바꾸기)
  fill: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentShadow,
  },
  fillText: {
    color: colors.onAccent,
  },
  slotName: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.accent,
  },
});
