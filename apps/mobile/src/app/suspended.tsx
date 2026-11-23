// 정지 화면. 관리자가 정지한 회원은 정지가 끝날 때까지 이 화면만 보고, 문의 메일·로그아웃·계정 삭제를 할 수 있다
import { REPORT_REASONS, RULES } from '@starlit-days/shared';
import { useEffect, useEffectEvent } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useAccountActions } from '../auth/account-actions';
import { useAuth } from '../auth/auth-context';
import { momentLabel } from '../auth/suspension';
import { CONTACT_EMAIL } from '../config';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';

export default function SuspendedScreen() {
  const { me, signOut, reloadMe } = useAuth();
  const { error, busy, contact, remove } = useAccountActions(
    '계정과 기록이 바로 지워지고 되돌릴 수 없어요. 신고·정지 기록은 1년 동안 보관해요. 정지가 끝날 때까지 같은 구글 계정으로 다시 가입할 수 없어요.',
  );

  // 앱이 다시 앞으로 오면 정지가 끝났거나 풀렸는지 다시 본다. 끝났으면 로그인 상태가 바뀌어 앱으로 들어간다
  const onForeground = useEffectEvent(() => {
    void reloadMe().catch(() => undefined);
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') onForeground();
    });
    return () => subscription.remove();
  }, []);

  const suspension = me?.suspension;
  if (!suspension) return null;
  // 신고 사유와 같은 순서의 이용 규칙 금지 행동
  const rule =
    RULES.sections[0].items[REPORT_REASONS.indexOf(suspension.reason)];

  return (
    <ScrollView style={local.scroll} contentContainerStyle={local.content}>
      <Text style={styles.title} accessibilityRole="header">
        앱 이용이 정지됐어요
      </Text>
      <Text style={styles.body}>
        {`이용 규칙을 어겨 ${momentLabel(suspension.endsAt)}까지 앱을 쓸 수 없어요.`}
      </Text>
      <View style={local.rule}>
        <Text style={styles.note}>어긴 규칙</Text>
        <Text style={styles.body}>{rule}</Text>
      </View>
      <Text style={styles.body}>
        잘못 정지됐다고 생각하면 메일로 알려 주세요.
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void contact()}
        style={({ pressed }) => [styles.quietButton, pressed && styles.pressed]}
      >
        <Text style={styles.quietButtonText}>문의하기</Text>
        <Text style={styles.note}>{CONTACT_EMAIL}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={signOut}
        style={({ pressed }) => [styles.quietButton, pressed && styles.pressed]}
      >
        <Text style={styles.quietButtonText}>로그아웃</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void remove()}
        style={({ pressed }) => [
          styles.quietButton,
          busy && styles.disabled,
          pressed && styles.pressed,
        ]}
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
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 항목이 화면보다 길면(320×568 등) 스크롤하고, 짧으면 가운데에 둔다. 넓은 웹에서는 폭을 둔다
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  rule: {
    gap: 4,
    padding: 16,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
});
