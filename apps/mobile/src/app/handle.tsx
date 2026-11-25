// 핸들 화면. 설정의 「핸들」로 열고, 친구가 나를 찾는 핸들(@아이디)을 바꾼다.
// 핸들은 다른 회원에게 보이지 않고 정확히 넣어 검색한 사람만 나를 찾는다
import {
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
  normalizeHandle,
} from '@starlit-days/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { handleInputProps } from '../friends/handle-input';
import { showToast } from '../ui/dialog';
import { BackButton } from '../ui/back-button';
import { colors, fonts, styles } from '../ui/styles';
import { Text, TextInput } from '../ui/text';

const RULE = `영문·숫자·밑줄(_)로 ${HANDLE_MIN_LENGTH}~${HANDLE_MAX_LENGTH}자까지 지을 수 있어요.`;

// 서버가 받지 않은 까닭을 문구로 바꾼다. 금칙어는 어느 말인지 알려 주지 않는다
function saveError(error: unknown): string {
  if (error instanceof ApiError && error.code === 'handle-taken')
    return '다른 이웃이 쓰고 있는 핸들이에요. 다른 핸들을 지어 주세요.';
  if (error instanceof ApiError && error.code === 'banned-word')
    return '쓸 수 없는 말이 들어 있어요. 다른 핸들을 지어 주세요.';
  // 설정에서는 체험 회원이 이 화면에 오지 못하지만, 웹 체험판은 주소로 바로 열 수 있다
  if (error instanceof ApiError && error.code === 'demo')
    return '체험판에서는 핸들을 바꿀 수 없어요.';
  return errorMessage(error);
}

export default function HandleScreen() {
  const { me, saveHandle } = useAuth();
  const [text, setText] = useState(me?.handle ?? '');
  // 규칙에 맞지 않는 핸들을 보내려 했는지
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  async function onSave() {
    if (busy) return;
    const handle = normalizeHandle(text);
    setInvalid(handle === null);
    if (handle === null) return;
    if (handle === me?.handle) {
      router.back();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveHandle(handle);
      router.back();
      showToast('저장했어요.');
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(saveError(caught));
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={local.scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        local.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <BackButton />
      <Text style={styles.title} accessibilityRole="header">
        핸들
      </Text>
      <Text style={styles.body}>
        친구가 「친구」 화면에서 이 핸들을 넣으면 나를 찾을 수 있어요. 다른
        이웃에게는 보이지 않아요.
      </Text>
      <TextInput
        {...handleInputProps}
        accessibilityLabel="핸들"
        value={text}
        onChangeText={setText}
        placeholder="예: moonlight_7"
        placeholderTextColor={colors.muted}
        // 앞에 @를 붙여 넣어도 15자를 다 쓸 수 있게 한 자 더 받는다(@는 저장할 때 뗀다)
        maxLength={HANDLE_MAX_LENGTH + 1}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => void onSave()}
        style={local.input}
      />
      {/* 규칙에 맞지 않으면 같은 말을 한 번 더 쓰지 않고 안내를 오류로 바꾼다 */}
      <Text
        style={invalid ? styles.error : styles.note}
        accessibilityRole={invalid ? 'alert' : undefined}
      >
        {`${RULE} 바꾸면 예전 핸들은 다른 이웃이 쓸 수 있어요.`}
      </Text>
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={() => void onSave()}
        style={({ pressed }) => [
          styles.button,
          busy && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.buttonText}>저장하기</Text>
      </Pressable>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 넓은 웹 화면에서도 글이 한 줄로 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 16,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
});
