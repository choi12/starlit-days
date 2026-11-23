// 친구 탭의 「신청」. 안에서 「받은 신청 N」(수락·거절)과 「보낸 신청 N」(신청했어요·취소)을 작은 탭으로 나눈다
import type { FriendRequestView } from '@starlit-days/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { Member, MemberActions, NO_NAME } from './member';

export type RequestTab = 'received' | 'sent';
const REQUEST_TABS: { key: RequestTab; label: string }[] = [
  { key: 'received', label: '받은 신청' },
  { key: 'sent', label: '보낸 신청' },
];

type Props = {
  received: FriendRequestView[];
  sent: FriendRequestView[];
  tab: RequestTab;
  onTab: (tab: RequestTab) => void;
  // 처리 중인 신청이 있으면 신청 버튼을 모두 막는다
  busy: boolean;
  onAccept: (id: number) => void;
  onReject: (id: number) => void;
  onCancel: (id: number) => void;
};

export function RequestList({
  received,
  sent,
  tab,
  onTab,
  busy,
  onAccept,
  onReject,
  onCancel,
}: Props) {
  const lists = { received, sent };
  const button = ({ pressed }: { pressed: boolean }) => [
    styles.smallButton,
    busy && styles.disabled,
    pressed && styles.smallPressed,
  ];
  return (
    <>
      <View style={local.chips} accessibilityRole="tablist">
        {REQUEST_TABS.map(({ key, label }) => {
          const selected = tab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              aria-selected={selected}
              onPress={() => onTab(key)}
              style={[local.chip, selected && local.chipSelected]}
            >
              <Text
                style={[local.chipText, selected && local.chipTextSelected]}
              >
                {`${label} ${lists[key].length}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {tab === 'received' && received.length === 0 && (
        <Text style={styles.body}>받은 신청이 없어요.</Text>
      )}
      {tab === 'received' &&
        received.map((r) => (
          <Member key={r.id} {...r}>
            <MemberActions>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 수락`}
                aria-disabled={busy}
                disabled={busy}
                onPress={() => onAccept(r.id)}
                style={({ pressed }) => [
                  styles.smallButton,
                  local.accept,
                  busy && styles.disabled,
                  pressed && styles.smallPressed,
                ]}
              >
                <Text style={[styles.smallButtonText, local.acceptText]}>
                  수락
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 거절`}
                aria-disabled={busy}
                disabled={busy}
                onPress={() => onReject(r.id)}
                style={button}
              >
                <Text style={styles.smallButtonText}>거절</Text>
              </Pressable>
            </MemberActions>
          </Member>
        ))}
      {tab === 'sent' && sent.length === 0 && (
        <Text style={styles.body}>보낸 신청이 없어요.</Text>
      )}
      {tab === 'sent' &&
        sent.map((r) => (
          <Member key={r.id} {...r}>
            <MemberActions>
              <Text style={styles.note}>신청했어요</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 취소`}
                aria-disabled={busy}
                disabled={busy}
                onPress={() => onCancel(r.id)}
                style={button}
              >
                <Text style={styles.smallButtonText}>취소</Text>
              </Pressable>
            </MemberActions>
          </Member>
        ))}
    </>
  );
}

const local = StyleSheet.create({
  // 작은 탭과 그 아래 목록 사이를 목록 줄 사이보다 넓게 띄운다
  chips: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  // 「신청」 탭 안의 작은 탭. 위 큰 탭(노랑)과 갈리게 고른 것은 흰 바탕이다
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.muted,
  },
  chipTextSelected: {
    color: colors.onPrimary,
  },
  accept: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentShadow,
  },
  acceptText: {
    color: colors.onAccent,
  },
});
