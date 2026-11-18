// 설정 화면. 캐릭터 꾸미기, 닉네임, 하루가 바뀌는 시각, 차단한 이웃, 이용 규칙, 문의하기, 로그아웃, 계정 삭제를 모은다
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { CONTACT_EMAIL } from '../config';
import { dayStartLabel } from '../day-settings';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';

export default function SettingsScreen() {
  // 서버에 닿지 못해 내 정보가 없으면 로그아웃·계정 삭제만 보인다
  const { me, signOut, deleteAccount } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  // 메일 앱이 없으면 주소를 알려 준다
  async function onContact() {
    setError(null);
    try {
      await Linking.openURL(`mailto:${CONTACT_EMAIL}`);
    } catch {
      setError(`메일 앱을 열지 못했어요. ${CONTACT_EMAIL} 주소로 보내 주세요.`);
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
    // 항목이 화면보다 길면(320×568 등) 스크롤한다. 짧으면 지금처럼 가운데에 둔다
    <ScrollView style={local.scroll} contentContainerStyle={local.content}>
      <Text style={styles.title} accessibilityRole="header">
        설정
      </Text>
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
      {me?.nickname && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => router.push('/nickname')}
          style={styles.quietButton}
        >
          <Text style={styles.quietButtonText}>닉네임</Text>
          <Text style={styles.note}>{me.nickname}</Text>
        </Pressable>
      )}
      {me && me.dayStartHour !== null && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => router.push('/day-start')}
          style={styles.quietButton}
        >
          <Text style={styles.quietButtonText}>하루가 바뀌는 시각</Text>
          <Text style={styles.note}>{dayStartLabel(me.dayStartHour)}</Text>
        </Pressable>
      )}
      {me && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => router.push('/blocks')}
          style={styles.quietButton}
        >
          <Text style={styles.quietButtonText}>차단한 이웃</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => router.push('/rules')}
        style={styles.quietButton}
      >
        <Text style={styles.quietButtonText}>이용 규칙</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void onContact()}
        style={styles.quietButton}
      >
        <Text style={styles.quietButtonText}>문의하기</Text>
        <Text style={styles.note}>{CONTACT_EMAIL}</Text>
      </Pressable>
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
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => router.back()}
        style={styles.quietButton}
      >
        <Text style={styles.quietButtonText}>돌아가기</Text>
      </Pressable>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
});
