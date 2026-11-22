// 펫 이름 창. 「내 방」에서 펫이 이름을 물을 때(새 이름이나 「그대로 둘래」)와 꾸미기 「펫」 탭의 「이름 바꾸기」(새 이름이나 「기본 이름으로」)가 같이 쓴다.
// 키보드가 뜨면 창이 키보드 위로 올라간다
import {
  PET_KINDS,
  NAME_MAX_LENGTH,
  normalizeName,
  type PetKind,
} from '@starlit-days/pixel-art';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { Sheet } from '../ui/sheet';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const RULE = `한글·영문·숫자로 ${NAME_MAX_LENGTH}자까지 지을 수 있어요.`;
// 기본 이름을 고르는 버튼. 방에서 처음 물을 때는 지금 이름(기본 이름)을 두고, 꾸미기에서는 지은 이름을 기본 이름으로 돌린다
const KEEP = { ask: '그대로 둘래', rename: '기본 이름으로' };

type Props = {
  // 이름을 지을 펫. 없으면 창을 닫는다
  kind: PetKind | null;
  mode: 'ask' | 'rename';
  // 회원이 지은 이름. 없으면 기본 이름이다. 창의 제목에 쓰고 입력 칸을 이 이름으로 채워 연다
  current?: string | null;
  busy: boolean;
  error: string | null;
  // name이 null이면 기본 이름을 쓴다
  onAnswer: (name: string | null) => void;
  onClose: () => void;
};

export function PetNameSheet({ kind, ...rest }: Props) {
  // 열 때마다 지은 이름(없으면 빈 칸)으로 새로 시작한다
  if (!kind) return null;
  return <NameForm kind={kind} {...rest} />;
}

function NameForm({
  kind,
  mode,
  current,
  busy,
  error,
  onAnswer,
  onClose,
}: Omit<Props, 'kind'> & { kind: PetKind }) {
  const [text, setText] = useState(current ?? '');
  // 빈 이름이거나 규칙에 맞지 않는 이름을 보내려 했는지
  const [problem, setProblem] = useState<'blank' | 'rule' | null>(null);
  const fallback = PET_KINDS[kind].name;

  function submit() {
    if (busy) return;
    if (text.trim() === '') {
      setProblem('blank');
      return;
    }
    const next = normalizeName(text);
    setProblem(next === null ? 'rule' : null);
    if (next !== null) onAnswer(next);
  }

  const message = problem === 'blank' ? '새 이름을 적어 주세요.' : error;
  return (
    <Sheet visible title={`${current ?? fallback}의 새 이름`} onClose={onClose}>
      <TextInput
        accessibilityLabel="펫 이름"
        value={text}
        onChangeText={setText}
        placeholder={fallback}
        placeholderTextColor={colors.muted}
        autoFocus
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={submit}
        style={local.input}
      />
      {/* 규칙에 맞지 않으면 같은 말을 한 번 더 쓰지 않고 안내를 오류로 바꾼다 */}
      <Text
        style={problem === 'rule' ? styles.error : styles.note}
        accessibilityRole={problem === 'rule' ? 'alert' : undefined}
      >
        {RULE}
      </Text>
      {message && (
        <Text style={styles.error} accessibilityRole="alert">
          {message}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={submit}
        style={({ pressed }) => [
          styles.button,
          busy && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.buttonText}>이 이름으로 부를게</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={() => onAnswer(null)}
        style={({ pressed }) => [styles.quietButton, pressed && styles.pressed]}
      >
        <Text style={styles.quietButtonText}>{KEEP[mode]}</Text>
      </Pressable>
    </Sheet>
  );
}

const local = StyleSheet.create({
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
