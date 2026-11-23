// 할 일의 하루가 바뀌는 시각을 고르는 화면. 가입 뒤 캐릭터 만들기 다음 단계와 설정의 「하루가 바뀌는 시각」이 같이 쓴다
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { DAY_START_HOURS, dayStartLabel } from '../day-settings';
import { showToast } from '../ui/dialog';
import { BackButton } from '../ui/back-button';
import { ChangeLaterNote } from '../ui/change-later-note';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

export default function DayStartScreen() {
  const { status, me, saveDaySettings } = useAuth();
  // 가입 단계인지는 처음 열 때 정한다(저장하면 status가 signed-in으로 바뀐다)
  const [firstTime] = useState(() => status === 'needs-day-start');
  // 처음 고를 때는 자정을 골라 둔다. 보통 자정이 지나면 하루가 끝났다고 생각한다
  const [hour, setHour] = useState(me?.dayStartHour ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  async function onSave() {
    setBusy(true);
    setError(null);
    try {
      await saveDaySettings(hour);
      // 처음 고르면 뒤로 갈 화면이 없어서 「내 방」 탭으로 바꿔 연다
      if (firstTime) router.replace('/');
      else {
        router.back();
        showToast('저장했어요.');
      }
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      setBusy(false);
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
      {!firstTime && <BackButton />}
      <Text style={styles.title} accessibilityRole="header">
        하루가 바뀌는 시각
      </Text>
      <Text style={styles.body}>
        할 일의 하루는 이 시각에 바뀌어요. 그 전에 끝낸 할 일은 전날 기록이
        돼요.
      </Text>
      <Text style={styles.note}>
        밤늦게 할 일을 끝낸다면 새벽 시각을 골라 보세요.
      </Text>
      <View
        style={local.options}
        accessibilityRole="radiogroup"
        accessibilityLabel="하루가 바뀌는 시각"
      >
        {DAY_START_HOURS.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            aria-checked={value === hour}
            onPress={() => setHour(value)}
            style={[local.option, value === hour && local.selected]}
          >
            <Text style={local.optionText}>{dayStartLabel(value)}</Text>
          </Pressable>
        ))}
      </View>
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {firstTime && <ChangeLaterNote />}
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={onSave}
        style={({ pressed }) => [
          styles.button,
          busy && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.buttonText}>
          {firstTime ? '시작하기' : '저장하기'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 다른 화면처럼 위에서 시작하고, 넓은 웹 화면에서도 글이 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 16,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // 고르지 않은 칸도 같은 굵기의 투명 테두리를 둬서 고를 때 크기가 바뀌지 않게 한다
  option: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.accent,
  },
  optionText: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
});
