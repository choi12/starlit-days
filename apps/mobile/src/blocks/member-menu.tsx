// 다른 회원의 「⋯」 메뉴. 아래에서 뜨는 창에 「신고하기」와 「차단하기」를 둔다. 신고는 같은 창에서 사유를 고르면 바로 보내고,
// 보낸 뒤 차단할지 묻는다. 차단은 확인 창을 거친다. 이웃 방 주인, 방명록 글을 쓴 이웃, 소식의 응원한 이웃이 같이 쓴다.
// 친구 화면의 친구는 맨 위에 「친구 끊기」(확인 창을 거친다)가 더 있다
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ReportReason,
} from '@starlit-days/shared';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { unfriend as unfriendMember } from '../friends/api';
import { confirm } from '../ui/confirm';
import { showToast } from '../ui/dialog';
import { Sheet } from '../ui/sheet';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { type BlockTarget, blockMember, reportMember } from './api';

// 메뉴를 연 회원. name은 화면에 보인 닉네임(없으면 「이웃」)이다
export type MenuMember = { name: string; target: BlockTarget };

type Props = {
  // null이면 닫혀 있다
  member: MenuMember | null;
  onClose: () => void;
  // 차단한 뒤에 부른다. 메뉴는 이미 닫혔다
  onBlocked: (member: MenuMember) => void;
  // 넘기면 방 열쇠로 가리킨 회원에게 「친구 끊기」를 보이고, 끊은 뒤(이미 친구가 아니었어도) 부른다. 메뉴는 이미 닫혔다
  onUnfriended?: (member: MenuMember) => void;
};

// 처음 메뉴, 신고 사유 고르기, 신고를 보낸 뒤
type Step = 'menu' | 'reasons' | 'reported';

// 가리킨 자리에 그 회원이 없으면(다른 기기에서 이웃 바꾸기, 지운 글, 지난 응원) 404다
function menuError(error: unknown): string {
  if (error instanceof ApiError && error.status === 404)
    return '이 이웃을 찾을 수 없어요. 화면을 다시 열어 주세요.';
  if (error instanceof ApiError && error.code === 'daily-limit')
    return '24시간 동안 보낼 수 있는 신고를 모두 보냈어요. 나중에 다시 해 주세요.';
  return errorMessage(error);
}

export function MemberMenu({
  member,
  onClose,
  onBlocked,
  onUnfriended,
}: Props) {
  const { withSession } = useAuth();
  // 닫히는 동안에도 제목과 단계가 남게 마지막으로 연 회원을 둔다. 새로 열면 처음 메뉴부터다
  const [shown, setShown] = useState(member);
  const [step, setStep] = useState<Step>('menu');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (member && member !== shown) {
    setShown(member);
    setStep('menu');
  }

  function close() {
    setError(null);
    onClose();
  }

  function pickReason() {
    setError(null);
    setStep('reasons');
  }

  async function report(reason: ReportReason) {
    if (!member) return;
    setBusy(true);
    setError(null);
    try {
      await withSession((token) => reportMember(token, member.target, reason));
      setStep('reported');
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(menuError(caught));
    } finally {
      setBusy(false);
    }
  }

  // 확인 창은 메뉴를 연 채로 띄우고, 차단한 뒤에 메뉴를 닫는다. 취소하면 메뉴가 그대로 열려 있다
  async function block() {
    if (!member) return;
    const ok = await confirm(
      `${member.name} 님을 차단할까요?`,
      '서로의 건물과 방에서 빠지고, 내 방명록과 소식에서도 보이지 않아요. 상대에게는 알리지 않고, 설정의 「차단한 이웃」에서 풀 수 있어요.',
      '차단하기',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await withSession((token) => blockMember(token, member.target));
      close();
      showToast(`${member.name} 님을 차단했어요.`);
      onBlocked(member);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(menuError(caught));
    } finally {
      setBusy(false);
    }
  }

  // 확인 창은 메뉴를 연 채로 띄우고, 끊은 뒤에 메뉴를 닫는다. 다른 기기에서 먼저 끊었으면(404) 끊은 것과 같다
  async function unfriend(roomKey: string) {
    if (!member) return;
    const ok = await confirm(
      `${member.name} 님과 친구를 끊을까요?`,
      '서로의 친구 목록에서 빠져요. 상대에게는 알리지 않아요.',
      '끊기',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await withSession((token) => unfriendMember(token, roomKey)).catch(
        (caught: unknown) => {
          if (!(caught instanceof ApiError && caught.status === 404))
            throw caught;
        },
      );
      close();
      showToast(`${member.name} 님과 친구를 끊었어요.`);
      onUnfriended?.(member);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const blockButton = (
    <Pressable
      accessibilityRole="button"
      aria-disabled={busy}
      disabled={busy}
      onPress={() => void block()}
      style={({ pressed }) => [
        styles.quietButton,
        busy && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.quietButtonText, local.danger]}>차단하기</Text>
    </Pressable>
  );
  const post = shown !== null && 'guestbookEntryId' in shown.target;
  const friendKey =
    onUnfriended && shown !== null && 'roomKey' in shown.target
      ? shown.target.roomKey
      : null;

  return (
    <Sheet visible={member !== null} title={shown?.name ?? ''} onClose={close}>
      {step === 'menu' && (
        <>
          {friendKey !== null && (
            <Pressable
              accessibilityRole="button"
              aria-disabled={busy}
              disabled={busy}
              onPress={() => void unfriend(friendKey)}
              style={({ pressed }) => [
                styles.quietButton,
                busy && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.quietButtonText}>친구 끊기</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={pickReason}
            style={({ pressed }) => [
              styles.quietButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quietButtonText}>신고하기</Text>
          </Pressable>
          {blockButton}
        </>
      )}
      {step === 'reasons' && (
        <>
          <Text style={styles.body}>
            {post
              ? '이 글이 어긴 이용 규칙을 골라 주세요.'
              : '이 닉네임이 어긴 이용 규칙을 골라 주세요.'}
          </Text>
          {REPORT_REASONS.map((reason) => (
            <Pressable
              key={reason}
              accessibilityRole="button"
              aria-disabled={busy}
              disabled={busy}
              onPress={() => void report(reason)}
              style={({ pressed }) => [
                styles.quietButton,
                busy && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.quietButtonText}>
                {REPORT_REASON_LABELS[reason]}
              </Text>
            </Pressable>
          ))}
        </>
      )}
      {step === 'reported' && (
        <>
          <Text style={styles.body} accessibilityRole="alert">
            신고했어요. 확인한 뒤 규칙에 따라 조치해요.
          </Text>
          <Text style={styles.body}>{`${shown?.name} 님을 차단할까요?`}</Text>
          {blockButton}
        </>
      )}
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
