// 다른 회원의 「⋯」 메뉴. 아래에서 뜨는 창에 「차단하기」를 두고, 누르면 확인 창을 거쳐 차단한다.
// 이웃 방 주인, 방명록 글을 쓴 이웃, 소식의 응원한 이웃이 같이 쓴다
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { confirm } from '../ui/confirm';
import { Sheet } from '../ui/sheet';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { type BlockTarget, blockMember } from './api';

// 메뉴를 연 회원. name은 화면에 보인 닉네임(없으면 「이웃」)이다
export type MenuMember = { name: string; target: BlockTarget };

type Props = {
  // null이면 닫혀 있다
  member: MenuMember | null;
  onClose: () => void;
  // 차단한 뒤에 부른다. 메뉴는 이미 닫혔다
  onBlocked: (member: MenuMember) => void;
};

// 가리킨 자리에 그 회원이 없으면(다른 기기에서 이웃 바꾸기, 지운 글, 지난 응원) 404다
function blockError(error: unknown): string {
  return error instanceof ApiError && error.status === 404
    ? '이 이웃을 찾을 수 없어요. 화면을 다시 열어 주세요.'
    : errorMessage(error);
}

export function MemberMenu({ member, onClose, onBlocked }: Props) {
  const { withSession } = useAuth();
  // 닫히는 동안에도 제목이 남게 마지막으로 연 회원을 둔다
  const [shown, setShown] = useState(member);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (member && member !== shown) setShown(member);

  function close() {
    setError(null);
    onClose();
  }

  // 확인 창은 메뉴를 연 채로 띄우고, 차단한 뒤에 메뉴를 닫는다. 취소하면 메뉴가 그대로 열려 있다
  async function block() {
    if (!member) return;
    const ok = await confirm(
      `${member.name}님을 차단할까요?`,
      '서로의 건물과 방에서 빠지고, 내 방명록과 소식에서도 보이지 않아요. 상대에게는 알리지 않고, 설정의 「차단한 이웃」에서 풀 수 있어요.',
      '차단하기',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await withSession((token) => blockMember(token, member.target));
      close();
      onBlocked(member);
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(blockError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={member !== null} title={shown?.name ?? ''} onClose={close}>
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={() => void block()}
        style={[styles.quietButton, busy && styles.disabled]}
      >
        <Text style={[styles.quietButtonText, local.danger]}>차단하기</Text>
      </Pressable>
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </Sheet>
  );
}

const local = StyleSheet.create({
  danger: { color: colors.danger },
});
