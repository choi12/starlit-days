// 로그인한 회원의 첫 화면. 지금은 가입일과 로그아웃·계정 삭제만 있고, 내 방은 PR ④에서 들어온다
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { fetchMe, isUnauthenticated, type Me } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { colors, styles } from '../ui/styles';

const joinedDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'long',
});

export default function HomeScreen() {
  const { withSession, signOut, deleteAccount } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 화면이 처음 열릴 때 한 번 부른다
  const fetchOnOpen = useEffectEvent(() => withSession(fetchMe));
  useEffect(() => {
    fetchOnOpen().then(setMe, (caught: unknown) => {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    });
  }, []);

  async function retry() {
    setError(null);
    try {
      setMe(await withSession(fetchMe));
    } catch (caught) {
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
      {me && (
        <Text style={styles.body}>
          {joinedDate.format(new Date(me.createdAt))}에 가입했어요.
        </Text>
      )}
      {error && (
        <>
          <Text style={styles.error} accessibilityRole="alert">
            {error}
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
      <StatusBar style="dark" />
    </View>
  );
}
