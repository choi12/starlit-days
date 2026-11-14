// 가입 화면. 「만 14세 이상」을 체크해야 가입하고, 체크하기 전에는 서버에 아무것도 남지 않는다
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { colors, styles } from '../ui/styles';

export default function SignUpScreen() {
  const { completeSignup, cancelSignup } = useAuth();
  const [olderThan14, setOlderThan14] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSignUp() {
    setBusy(true);
    setError(null);
    try {
      await completeSignup();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        처음 오셨네요
      </Text>
      <Text style={styles.body}>
        Starlit Days는 만 14세 이상만 가입할 수 있어요. 구글 계정의 이름과
        이메일은 받지 않아요.
      </Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: olderThan14 }}
        onPress={() => setOlderThan14(!olderThan14)}
        style={local.checkRow}
      >
        <View style={[local.box, olderThan14 && local.boxChecked]}>
          {olderThan14 && <Text style={local.check}>✓</Text>}
        </View>
        <Text style={styles.body}>만 14세 이상이에요</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !olderThan14 || busy }}
        disabled={!olderThan14 || busy}
        onPress={onSignUp}
        style={[styles.button, (!olderThan14 || busy) && styles.disabled]}
      >
        <Text style={styles.buttonText}>가입하기</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={cancelSignup}
        style={styles.quietButton}
      >
        <Text style={styles.quietButtonText}>취소</Text>
      </Pressable>
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <StatusBar style="dark" />
    </View>
  );
}

const local = StyleSheet.create({
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  check: {
    color: '#ffffff',
    fontWeight: '700',
  },
});
