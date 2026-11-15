// 로그인한 회원의 첫 화면. 지금은 내 캐릭터·가입일·캐릭터 꾸미기와 로그아웃·계정 삭제만 있고, 내 방은 PR ④에서 들어온다
import { avatarWithPet } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { PixelArt } from '../ui/pixel-art';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';

const joinedDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'long',
});

export default function HomeScreen() {
  // 내 정보는 로그인할 때 받아 둔다. 서버에 닿지 못해 없으면 다시 불러오기를 보인다
  const { me, reloadMe, signOut, deleteAccount } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function retry() {
    setError(null);
    try {
      await reloadMe();
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    }
  }

  async function onDelete() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      setBusy(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      '계정을 지울까요?',
      '계정과 기록이 바로 지워지고 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '지우기', style: 'destructive', onPress: onDelete },
      ],
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        Starlit Days
      </Text>
      {me?.avatar && (
        <View
          style={styles.artBox}
          accessible
          accessibilityRole="image"
          accessibilityLabel="내 캐릭터와 펫"
        >
          <PixelArt grid={avatarWithPet(me.avatar)} cell={5} />
        </View>
      )}
      {me && (
        <Text style={styles.body}>
          {joinedDate.format(new Date(me.createdAt))}에 가입했어요.
        </Text>
      )}
      {!me && (
        <>
          <Text style={styles.error} accessibilityRole="alert">
            내 정보를 불러오지 못했어요.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={styles.quietButton}
          >
            <Text style={styles.quietButtonText}>다시 불러오기</Text>
          </Pressable>
        </>
      )}
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {me?.avatar && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => router.push('/avatar')}
          style={styles.quietButton}
        >
          <Text style={styles.quietButtonText}>캐릭터 꾸미기</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={signOut}
        style={styles.quietButton}
      >
        <Text style={styles.quietButtonText}>로그아웃</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={confirmDelete}
        style={[styles.quietButton, busy && styles.disabled]}
      >
        <Text style={[styles.quietButtonText, { color: colors.danger }]}>
          계정 삭제
        </Text>
      </Pressable>
    </View>
  );
}
