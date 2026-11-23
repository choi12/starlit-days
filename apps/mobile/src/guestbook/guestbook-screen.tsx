// 방명록 화면. 손님(이웃 방의 「방명록」 버튼, room이 그 방의 건물 칸이나 방 열쇠)과 방 주인(「내 방」의 「방명록」 버튼, room이 null)이 같이 쓴다.
// 최근 30일 글을 늦게 쓴 순으로 50개씩, 쓴 사람의 모습 옆 말풍선으로 보여 준다. 손님은 아래 떠 있는 판에서 글을 남기고 내 글만, 주인은 모든 글을 휴지통으로 지운다.
// 손님이 방 주인과 친구면 쓰는 판에 「비밀글」 체크가 있다. 비밀글은 방 주인과 쓴 사람에게 자물쇠와 함께 보이고, 다른 사람에게는 글 없이
// 쓴 사람과 「비밀글이에요」 자리만 보인다(지우기·「⋯」 메뉴 없음).
// 쓴 사람의 모습·닉네임을 누르면 그 사람의 방(내 글이면 「내 방」 탭)으로 간다. 남의 글에는 「⋯」 메뉴(차단하기)가 있다. 주인이 차단하면 그 이웃의 글이 내 방명록에서 빠지고, 손님이 차단하면 이 방의 글은 그대로라 차단했다고만 알린다.
// 주인은 첫 쪽을 받으면 본 글의 시각을 서버에 남겨 「방명록」 버튼의 새 글 점을 끈다
import type { GuestbookEntryView } from '@starlit-days/shared';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { type MenuMember, MemberMenu } from '../blocks/member-menu';
import type { RoomTarget } from '../neighbors/api';
import { BackButton } from '../ui/back-button';
import { confirm } from '../ui/confirm';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { Composer } from './composer';
import { EntryRow, NO_NAME } from './entry-row';
import {
  useDeleteGuestbookEntry,
  useGuestbookQuery,
  useWriteGuestbook,
} from './queries';

type Props = {
  // 손님으로 연 이웃 방의 건물 칸이나 방 열쇠. 내 방명록이면 null이다
  room: RoomTarget | null;
  // 손님으로 열 때 안내에 쓸 방 주인 닉네임
  owner?: string | null;
};

// 칸으로 연 방은 그 칸의 이웃이 바뀌었거나(다른 기기에서 이웃 바꾸기) 탈퇴했으면, 열쇠로 연 방은 탈퇴했거나 어느 쪽이든 차단했으면 404다
function loadError(error: unknown, room: RoomTarget | null): string {
  if (!(error instanceof ApiError && error.status === 404))
    return errorMessage(error);
  return room && 'roomKey' in room
    ? '이 이웃의 방은 지금 열 수 없어요.'
    : '이 이웃은 이제 건물에 없어요. 건물로 돌아가 다시 골라 주세요.';
}

// 쓴 사람의 방으로 간다. 내 글이면 쌓인 화면을 닫고 「내 방」 탭으로 간다
function openWriter(entry: GuestbookEntryView) {
  if (entry.mine) router.dismissTo('/');
  else
    router.push({
      pathname: '/rooms/[key]',
      params: { key: entry.roomKey },
    });
}

// 서버가 받지 않은 까닭을 문구로 바꾼다. 욕설은 어느 말인지 알려 주지 않는다
function writeError(error: unknown, room: RoomTarget): string {
  if (error instanceof ApiError) {
    if (error.code === 'banned-word')
      return '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 남겨 주세요.';
    if (error.code === 'too-fast')
      return '조금 천천히 남겨 주세요. 1분에 3개까지 남길 수 있어요.';
    if (error.code === 'daily-limit')
      return '오늘은 더 남길 수 없어요. 24시간에 50개까지 남길 수 있어요.';
    if (error.code === 'rules-required')
      return '이용 규칙이 바뀌었어요. 앱을 업데이트한 뒤 다시 해 주세요.';
    if (error.code === 'not-friends')
      return '이제 친구가 아니라서 비밀글을 남길 수 없어요.';
  }
  return loadError(error, room);
}

export function GuestbookScreen({ room, owner }: Props) {
  const { reloadMe } = useAuth();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const query = useGuestbookQuery(room, focused);
  const entries = query.data?.pages.flatMap((page) => page.entries) ?? null;
  // 손님과 방 주인이 친구인지. 친구면 비밀글을 남길 수 있다
  const friend = query.data?.pages[0]?.friend ?? false;
  // 「n분 전」을 셀 기기 시각. 목록을 받거나 글을 남기면 바뀐다
  const now = query.dataUpdatedAt;
  const writeEntry = useWriteGuestbook(room);
  const removeEntry = useDeleteGuestbookEntry(room);
  // 지우지 못한 까닭
  const [actionError, setActionError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuMember | null>(null);
  // 손님이 차단한 뒤 보이는 안내
  const [notice, setNotice] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const guest = room !== null;

  // 남긴 글을 목록 맨 위에 두고 그리로 올라간다. 남기면 null, 못 남기면 입력 칸에 보일 문구다
  async function write(body: string, secret: boolean): Promise<string | null> {
    if (room === null) return null;
    try {
      await writeEntry.mutateAsync({ body, secret });
      scroll.current?.scrollTo({ y: 0 });
      return null;
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어가서 보일 문구가 없다
      if (isUnauthenticated(caught)) return '';
      // 동의하지 않은 판이 있으면 내 정보를 다시 받아 닉네임·이용 규칙 화면으로 간다.
      // 앱에 든 판이 서버보다 옛것이면 화면이 바뀌지 않아 업데이트 안내가 남는다
      if (caught instanceof ApiError && caught.code === 'rules-required')
        await reloadMe().catch(() => {});
      return writeError(caught, room);
    }
  }

  async function remove(entry: GuestbookEntryView) {
    const ok = await confirm(
      '이 글을 지울까요?',
      '지운 글은 되돌릴 수 없어요.',
      '지우기',
    );
    if (!ok) return;
    setActionError(null);
    try {
      await removeEntry.mutateAsync(entry.id);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setActionError(errorMessage(caught));
    }
  }

  // 주인은 차단한 이웃의 글이 빠진 목록을 다시 받는다. 손님이 보는 이 방의 글은 방 주인과의 일이라 그대로다
  function blocked({ name }: MenuMember) {
    if (guest)
      setNotice(
        `${name} 님을 차단했어요. 이 방명록은 방 주인의 것이라 글은 그대로 보여요.`,
      );
    else void query.refetch();
  }

  // 다시 로그인하지 못했으면 로그인 화면으로 넘어가서 알릴 것이 없다
  const error =
    actionError ??
    (query.error && !isUnauthenticated(query.error)
      ? loadError(query.error, room)
      : null);
  // 제목 글꼴(써라운드)은 빠진 글자가 있어 정해진 문구만 쓰고, 회원이 지은 닉네임은 안내(본문 글꼴)에 둔다
  const title = guest ? '방명록' : '내 방명록';
  return (
    <KeyboardAvoidingView behavior="padding" style={local.screen}>
      {/* 키보드가 떠 있어도 「지우기」·「더 보기」를 한 번에 누른다 */}
      <ScrollView
        ref={scroll}
        style={local.scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          local.content,
          {
            paddingTop: insets.top + 16,
            paddingBottom: guest ? 16 : insets.bottom + 24,
          },
        ]}
      >
        <BackButton />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.note}>
          {guest
            ? `${owner || NO_NAME}의 방에 최근 30일 동안 남긴 글이에요. 방 주인과 놀러 온 이웃 모두 볼 수 있어요.${friend ? ' 비밀글로 남기면 방 주인과 나만 봐요.' : ''}`
            : '최근 30일 동안 내 방에 남긴 글이에요. 놀러 온 이웃도 같이 보지만 비밀글은 쓴 친구와 나만 봐요. 마음에 들지 않는 글은 지울 수 있어요.'}
        </Text>
        {notice && (
          <Text style={styles.body} accessibilityRole="alert">
            {notice}
          </Text>
        )}

        {entries?.length === 0 && (
          <Text style={styles.body}>
            {guest
              ? '아직 남긴 글이 없어요. 첫 글을 남겨 보세요.'
              : '아직 받은 글이 없어요. 이웃이 내 방에 글을 남기면 여기에 모여요.'}
          </Text>
        )}

        {entries?.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            now={now}
            onOpen={() => openWriter(entry)}
            // 손님은 내 글만, 방 주인은 모든 글을 지운다
            onRemove={guest && !entry.mine ? null : () => void remove(entry)}
            // 글을 볼 수 없는 비밀글은 신고할 글이 없어 메뉴가 없다(쓴 사람은 그 사람 방의 「⋯」에서 신고·차단한다)
            onMore={
              entry.mine || entry.body === null
                ? null
                : () =>
                    setMenu({
                      name: entry.nickname ?? NO_NAME,
                      target: { guestbookEntryId: entry.id },
                    })
            }
          />
        ))}

        {query.hasNextPage && (
          <Pressable
            accessibilityRole="button"
            aria-disabled={query.isFetchingNextPage}
            disabled={query.isFetchingNextPage}
            onPress={() => void query.fetchNextPage()}
            style={({ pressed }) => [
              styles.quietButton,
              query.isFetchingNextPage && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quietButtonText}>더 보기</Text>
          </Pressable>
        )}

        {error && (
          <View style={local.group}>
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
            {!entries && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void query.refetch()}
                style={({ pressed }) => [
                  styles.quietButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.quietButtonText}>다시 불러오기</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      {guest && entries && (
        <Composer onSend={write} friend={friend} bottom={insets.bottom} />
      )}
      <MemberMenu
        member={menu}
        onClose={() => setMenu(null)}
        onBlocked={blocked}
      />
    </KeyboardAvoidingView>
  );
}

const local = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  // 넓은 웹 화면에서도 목록이 한 줄로 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 16,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  group: {
    gap: 8,
  },
});
