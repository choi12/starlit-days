// 가입 화면. 「만 14세 이상」을 체크해야 가입하고, 체크하기 전에는 서버에 아무것도 남지 않는다
import { moon } from '@starlit-days/pixel-art';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { NightSky, type Star } from '../ui/night-sky';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const MOON = moon();

// 가운데 모은 내용의 위아래 빈 하늘의 별
const SKY_TOP: Star[] = [
  [8, 24, 'spark'],
  [26, 56, 'dot'],
  [52, 30, 'dot'],
  [80, 18, 'spark'],
  [92, 48, 'dot'],
];
const SKY_BOTTOM: Star[] = [
  [12, 20, 'dot'],
  [30, 58, 'spark'],
  [56, 36, 'dot'],
  [74, 14, 'dot'],
  [88, 48, 'spark'],
];

export default function SignUpScreen() {
  const { completeSignup, cancelSignup } = useAuth();
  const [olderThan14, setOlderThan14] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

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
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={local.sky}>
        <NightSky stars={SKY_TOP} cell={3} />
      </View>
      <View style={local.moon} aria-hidden>
        <PixelArt grid={MOON} cell={5} />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        처음 오셨네요
      </Text>
      <Text style={styles.body}>
        Starlit Days는 만 14세 이상만 가입할 수 있어요. 구글 계정의 이름과
        이메일은 받지 않아요.
      </Text>
      <Pressable
        accessibilityRole="checkbox"
        aria-checked={olderThan14}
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
        aria-disabled={!olderThan14 || busy}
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
      <View style={local.sky}>
        <NightSky stars={SKY_BOTTOM} cell={3} />
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  // 위아래 빈 하늘이 같은 몫을 나눠 내용이 가운데에 온다
  sky: { flex: 1 },
  moon: { alignSelf: 'flex-end', marginRight: 16 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  check: {
    fontFamily: fonts.body,
    fontWeight: '700',
    color: colors.onAccent,
  },
});
