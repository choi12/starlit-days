// 방명록 화면 아래 떠 있는 글쓰기 판. 「방명록 남기기」 제목, 글 입력 칸, (친구 방이면) 「비밀글」 체크와 남은 글자 수, 「남기기」 버튼. 입력은 이 안에서만 다시 그린다.
// 비밀글 체크는 남긴 뒤에도 그대로 둔다(저절로 풀리면 다음 글이 모르는 사이 모두에게 보일 수 있다)
import { guestbookIcon, lockIcon } from '@starlit-days/pixel-art';
import {
  flattenGuestbookText,
  GUESTBOOK_MAX_LENGTH,
  guestbookLength,
  normalizeGuestbookText,
} from '@starlit-days/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Checkbox } from '../ui/checkbox';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const BUBBLE = guestbookIcon();
const LOCK = lockIcon();

type Props = {
  // 남기면 null, 못 남기면 보일 문구다(빈 문구면 보일 것이 없다)
  onSend: (body: string, secret: boolean) => Promise<string | null>;
  // 방 주인과 친구면 「비밀글」 체크를 둔다
  friend: boolean;
  bottom: number;
};

export function Composer({ onSend, friend, bottom }: Props) {
  const [text, setText] = useState('');
  const [secret, setSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = guestbookLength(flattenGuestbookText(text));
  const over = length > GUESTBOOK_MAX_LENGTH;
  const blocked = busy || length === 0;

  async function send() {
    if (blocked) return;
    const body = normalizeGuestbookText(text);
    if (body === null) {
      setError(
        over
          ? `${GUESTBOOK_MAX_LENGTH}자까지 남길 수 있어요.`
          : '쓸 수 없는 글자가 들어 있어요.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onSend(body, friend && secret);
    if (failure === null) setText('');
    else setError(failure || null);
    setBusy(false);
  }

  return (
    <View style={[local.composer, { paddingBottom: bottom + 16 }]}>
      <View style={local.composerInner}>
        <View style={local.composerTitle}>
          <PixelArt grid={BUBBLE} cell={2} />
          <Text style={local.composerTitleText}>방명록 남기기</Text>
        </View>
        <TextInput
          accessibilityLabel="방명록 글"
          value={text}
          onChangeText={setText}
          placeholder="따뜻한 한마디를 남겨 주세요"
          placeholderTextColor={colors.muted}
          multiline
          // 줄바꿈은 띄어쓰기로 바뀌니 엔터는 보내기로 쓴다
          submitBehavior="submit"
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          style={local.input}
        />
        <View style={local.composerRow}>
          {friend && (
            <Checkbox
              checked={secret}
              onChange={setSecret}
              label="비밀글"
              icon={LOCK}
            />
          )}
          <Text
            style={[
              local.count,
              friend && local.countBeside,
              over && local.countOver,
            ]}
            accessibilityLabel={`${length}자, ${GUESTBOOK_MAX_LENGTH}자까지`}
          >
            {`${length}/${GUESTBOOK_MAX_LENGTH}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            aria-disabled={blocked}
            disabled={blocked}
            onPress={() => void send()}
            style={({ pressed }) => [
              styles.smallButton,
              local.send,
              blocked && styles.disabled,
              pressed && styles.smallPressed,
            ]}
          >
            <Text style={local.sendText}>남기기</Text>
          </Pressable>
        </View>
        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  // 위 모서리가 둥글고 그림자로 목록 위에 떠 있는 판
  composer: {
    paddingTop: 14,
    paddingHorizontal: 24,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.raised,
    boxShadow: '0 -6px 16px rgba(0, 0, 0, 0.35)',
  },
  composerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  composerTitleText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.text,
  },
  composerInner: {
    gap: 10,
    width: '100%',
    maxWidth: 592,
    alignSelf: 'center',
  },
  input: {
    minHeight: 52,
    maxHeight: 120,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.outline,
    // 판보다 어둡게 해 쓰는 곳이 드러나게 한다
    backgroundColor: colors.background,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    textAlignVertical: 'top',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  count: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  // 「비밀글」 체크가 왼쪽에 있으면 글자 수는 「남기기」 옆에 둔다
  countBeside: {
    flex: 1,
    textAlign: 'right',
  },
  countOver: {
    color: colors.danger,
  },
  send: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  sendText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
});
