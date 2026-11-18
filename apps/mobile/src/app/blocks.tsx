// 「차단한 이웃」 화면. 설정에서 연다. 내가 차단한 이웃의 모습·닉네임을 늦게 차단한 순으로 보이고, 확인 창을 거쳐 차단을 푼다
import { avatarWithPet } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import * as api from '../blocks/api';
import { confirm } from '../ui/confirm';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

// 닉네임이 생기기 전에 들어와 아직 짓지 않은 이웃을 부르는 이름
const NO_NAME = '이웃';

export default function BlocksScreen() {
  const { withSession } = useAuth();
  const insets = useSafeAreaInsets();
  const [blocks, setBlocks] = useState<api.BlockedMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 푸는 중인 차단 번호
  const [busy, setBusy] = useState<number | null>(null);

  function load(): Promise<void> {
    return withSession(api.fetchBlocks).then(
      (next) => {
        setBlocks(next.blocks);
        setError(null);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      },
    );
  }

  const loadBlocks = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    loadBlocks();
  }, []);

  async function unblock(member: api.BlockedMember) {
    const name = member.nickname ?? NO_NAME;
    const ok = await confirm(
      `${name}님 차단을 풀까요?`,
      '서로의 건물에 다시 들어올 수 있고, 내 방명록과 소식에서도 다시 보여요.',
      '풀기',
    );
    if (!ok) return;
    const drop = () =>
      setBlocks((shown) => shown?.filter(({ id }) => id !== member.id) ?? null);
    setBusy(member.id);
    setError(null);
    try {
      await withSession((token) => api.unblockMember(token, member.id));
      drop();
    } catch (caught) {
      // 다른 기기에서 먼저 풀었으면 목록에서 빼기만 한다
      if (caught instanceof ApiError && caught.status === 404) drop();
      else if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView
      style={local.scroll}
      contentContainerStyle={[
        local.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        style={[styles.smallButton, local.back]}
      >
        <Text style={styles.smallButtonText}>돌아가기</Text>
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">
        차단한 이웃
      </Text>
      <Text style={styles.note}>
        차단한 이웃과는 서로의 건물과 방에서 빠지고, 내 방명록과 소식에서도
        보이지 않아요. 상대에게는 알리지 않아요.
      </Text>

      {blocks?.length === 0 && (
        <Text style={styles.body}>차단한 이웃이 없어요.</Text>
      )}

      {blocks?.map((member) => {
        const name = member.nickname ?? NO_NAME;
        return (
          <View key={member.id} style={local.row}>
            <View style={local.art}>
              <PixelArt grid={avatarWithPet(member.avatar)} cell={2} />
            </View>
            <Text style={local.name}>{name}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name} 차단 풀기`}
              aria-disabled={busy === member.id}
              disabled={busy === member.id}
              onPress={() => void unblock(member)}
              style={[
                styles.smallButton,
                busy === member.id && styles.disabled,
              ]}
            >
              <Text style={styles.smallButtonText}>풀기</Text>
            </Pressable>
          </View>
        );
      })}

      {error && (
        <View style={local.group}>
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
          {!blocks && (
            <Pressable
              accessibilityRole="button"
              onPress={() => void load()}
              style={styles.quietButton}
            >
              <Text style={styles.quietButtonText}>다시 불러오기</Text>
            </Pressable>
          )}
        </View>
      )}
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
  back: {
    alignSelf: 'flex-start',
  },
  group: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // 도트 캐릭터는 밝은 보라 상자 위에 그린다
  art: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: colors.artBackdrop,
  },
  name: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
  },
});
