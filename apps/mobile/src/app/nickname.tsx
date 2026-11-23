// 닉네임 화면. 가입 흐름에서 모습 다음 단계(닉네임과 이용 규칙 동의)와 설정의 「닉네임」이 같이 쓴다.
// 가입 흐름에서는 이용 규칙을 보여 주고 동의 체크를 받은 뒤 동의 → 닉네임 순서로 보낸다. 규칙의 판이 바뀌면 지은 닉네임을 채운 채로 다시 열린다.
// 관리자가 신고를 처리하며 닉네임을 지웠으면 같은 흐름으로 열리고 지운 까닭을 한 줄 보여 준다
import { NAME_MAX_LENGTH, normalizeName } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { RulesText } from '../rules/rules-text';
import { Checkbox } from '../ui/checkbox';
import { showToast } from '../ui/dialog';
import { BackButton } from '../ui/back-button';
import { ChangeLaterNote } from '../ui/change-later-note';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const RULE = `한글·영문·숫자로 ${NAME_MAX_LENGTH}자까지 지을 수 있어요. 다른 회원과 같아도 괜찮아요.`;

// 서버가 받지 않은 까닭을 문구로 바꾼다. 금칙어는 어느 말인지 알려 주지 않는다
function saveError(error: unknown): string {
  if (error instanceof ApiError && error.code === 'banned-word')
    return '쓸 수 없는 말이 들어 있어요. 다른 닉네임을 지어 주세요.';
  if (error instanceof ApiError && error.code === 'rules-outdated')
    return '이용 규칙이 바뀌었어요. 앱을 업데이트한 뒤 다시 해 주세요.';
  return errorMessage(error);
}

export default function NicknameScreen() {
  const { status, me, agreeToRules, saveNickname } = useAuth();
  // 가입 흐름인지와 다음에 열 화면은 처음 열 때 정한다(저장하면 status가 바뀐다)
  const [firstTime] = useState(() => status === 'needs-nickname');
  const [next] = useState<'/day-start' | '/'>(() =>
    me?.dayStartHour === null ? '/day-start' : '/',
  );
  // 이미 지은 닉네임이 있으면 이용 규칙의 판이 바뀌어 다시 동의받는 것이다
  const [renewing] = useState(() => firstTime && Boolean(me?.nickname));
  const [removed] = useState(() => firstTime && Boolean(me?.nicknameRemoved));
  const [text, setText] = useState(me?.nickname ?? '');
  const [agreed, setAgreed] = useState(false);
  // 빈 닉네임이거나 규칙에 맞지 않는 닉네임을 보내려 했는지
  const [problem, setProblem] = useState<'blank' | 'rule' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const blocked = busy || (firstTime && !agreed);

  async function onSave() {
    if (blocked) return;
    if (text.trim() === '') {
      setProblem('blank');
      return;
    }
    const nickname = normalizeName(text);
    setProblem(nickname === null ? 'rule' : null);
    if (nickname === null) return;
    setBusy(true);
    setError(null);
    try {
      if (firstTime) await agreeToRules();
      await saveNickname(nickname);
      // 처음 지으면 뒤로 갈 화면이 없어서 다음 화면으로 바꿔 연다
      if (firstTime) router.replace(next);
      else {
        router.back();
        showToast('저장했어요.');
      }
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(saveError(caught));
      setBusy(false);
    }
  }

  const message = problem === 'blank' ? '닉네임을 적어 주세요.' : error;
  return (
    <ScrollView
      style={local.scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        local.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      {!firstTime && <BackButton />}
      <Text style={styles.title} accessibilityRole="header">
        {renewing ? '바뀐 이용 규칙' : firstTime ? '닉네임 짓기' : '닉네임'}
      </Text>
      {removed && (
        <Text style={styles.error}>
          이용 규칙에 맞지 않아 닉네임을 지웠어요.
        </Text>
      )}
      <Text style={styles.body}>
        {renewing
          ? '이용 규칙이 바뀌었어요. 읽고 동의해 주세요. 닉네임도 이대로 괜찮은지 봐 주세요.'
          : removed
            ? '규칙을 다시 읽고 새 닉네임을 지어 주세요. 이웃 방과 소식에서 내 모습과 함께 보이는 이름이에요.'
            : '이웃 방과 소식에서 내 모습과 함께 보이는 이름이에요.'}
      </Text>
      <TextInput
        accessibilityLabel="닉네임"
        value={text}
        onChangeText={setText}
        placeholder="예: 별빛"
        placeholderTextColor={colors.muted}
        // 처음에는 규칙을 먼저 읽도록 키보드를 바로 올리지 않는다
        autoFocus={!firstTime}
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={() => void onSave()}
        style={local.input}
      />
      {/* 규칙에 맞지 않으면 같은 말을 한 번 더 쓰지 않고 안내를 오류로 바꾼다 */}
      <Text
        style={problem === 'rule' ? styles.error : styles.note}
        accessibilityRole={problem === 'rule' ? 'alert' : undefined}
      >
        {RULE}
      </Text>

      {firstTime && (
        <>
          <View style={local.rules}>
            <Text style={local.rulesTitle} accessibilityRole="header">
              이용 규칙
            </Text>
            <RulesText />
          </View>
          <Checkbox
            checked={agreed}
            onChange={setAgreed}
            label="이용 규칙에 동의해요"
          />
        </>
      )}

      {message && (
        <Text style={styles.error} accessibilityRole="alert">
          {message}
        </Text>
      )}
      {firstTime && !renewing && <ChangeLaterNote />}
      <Pressable
        accessibilityRole="button"
        aria-disabled={blocked}
        disabled={blocked}
        onPress={() => void onSave()}
        style={({ pressed }) => [
          styles.button,
          blocked && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.buttonText}>{firstTime ? '다음' : '저장하기'}</Text>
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
  rules: {
    gap: 12,
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  rulesTitle: {
    fontFamily: fonts.body,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
  },
});
