// 로그인 화면. 구글 계정으로 로그인하고, 처음이면 가입 화면으로 넘어간다
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../auth/auth-context';
import { GoogleButton, googleSignInAvailable } from '../auth/google';
import { errorMessage } from '../auth/messages';
import { styles } from '../ui/styles';

export default function SignInScreen() {
  const { signIn, notice } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPress() {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        Starlit Days
      </Text>
      {googleSignInAvailable ? (
        <GoogleButton onPress={onPress} disabled={busy} />
      ) : (
        <Text style={styles.note}>
          웹에서는 아직 로그인할 수 없어요. iOS·Android 앱에서 로그인해 주세요.
        </Text>
      )}
      {notice && <Text style={styles.note}>{notice}</Text>}
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <StatusBar style="dark" />
    </View>
  );
}
