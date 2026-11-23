// 방명록 화면. 손님(이웃 방의 「방명록」 버튼, room이 그 방의 건물 칸이나 방 열쇠)과 방 주인(「내 방」의 「방명록」 버튼, room이 null)이 같이 쓴다.
// 최근 30일 글을 늦게 쓴 순으로 50개씩, 쓴 사람의 모습 옆 말풍선으로 보여 준다. 손님은 아래 떠 있는 판에서 글을 남기고 내 글만, 주인은 모든 글을 휴지통으로 지운다.
// 손님이 방 주인과 친구면 쓰는 판에 「비밀글」 체크가 있다. 비밀글은 방 주인과 쓴 사람에게 자물쇠와 함께 보이고, 다른 사람에게는 글 없이
// 쓴 사람과 「비밀글이에요」 자리만 보인다(지우기·「⋯」 메뉴 없음).
// 쓴 사람의 모습·닉네임을 누르면 그 사람의 방(내 글이면 「내 방」 탭)으로 간다. 남의 글에는 「⋯」 메뉴(차단하기)가 있다. 주인이 차단하면 그 이웃의 글이 내 방명록에서 빠지고, 손님이 차단하면 이 방의 글은 그대로라 차단했다고만 알린다.
// 주인은 첫 쪽을 받으면 본 글의 시각을 서버에 남겨 「방명록」 버튼의 새 글 점을 끈다
import {
  flattenGuestbookText,
  GUESTBOOK_MAX_LENGTH,
  type GuestbookEntryView,
  guestbookLength,
  type GuestbookPage,
  normalizeGuestbookText,
} from '@starlit-days/shared';
import {
  avatarWithPet,
  guestbookIcon,
  lockIcon,
  trashIcon,
} from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { type MenuMember, MemberMenu } from '../blocks/member-menu';
import { MoreButton } from '../blocks/more-button';
import type { RoomTarget } from '../neighbors/api';
import { Checkbox } from '../ui/checkbox';
import { confirm } from '../ui/confirm';
import { PixelArt } from '../ui/pixel-art';
import { BackButton } from '../ui/back-button';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import * as api from './api';
import { timeAgo } from './time-ago';

// 닉네임이 생기기 전에 쓰고 아직 짓지 않은 이웃을 부르는 이름
const NO_NAME = '이웃';
const TRASH = trashIcon();
const BUBBLE = guestbookIcon();
const LOCK = lockIcon();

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
  const { withSession, reloadMe } = useAuth();
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<GuestbookEntryView[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuMember | null>(null);
  // 손님이 차단한 뒤 보이는 안내
  const [notice, setNotice] = useState<string | null>(null);
  // 손님과 방 주인이 친구인지. 친구면 비밀글을 남길 수 있다
  const [friend, setFriend] = useState(false);
  // 「n분 전」을 셀 기기 시각. 목록을 받거나 글을 남길 때 바꾼다
  const [now, setNow] = useState(0);
  // 늦게 온 앞 응답을 버린다
  const latest = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const guest = room !== null;

  // 이웃 방의 방명록에만 friend가 있다
  function fetchPage(
    token: string,
    before?: number,
  ): Promise<GuestbookPage & { friend?: boolean }> {
    return room === null
      ? api.fetchMyGuestbook(token, before)
      : api.fetchGuestbook(token, room, before);
  }

  // 받은 첫 쪽에서 가장 늦게 쓴 글까지 본 것으로 남긴다. 글 번호와 쓴 시각의 순서가 조금 어긋날 수 있어 첫 글이 아니라 가장 늦은 시각을 고른다
  // (서버가 주는 ISO 8601 UTC 시각은 글자 순서가 시간 순서다). 남기지 못하면 다음에 새 글 점이 한 번 더 뜰 뿐이라 알리지 않는다
  function markSeen(shown: GuestbookEntryView[]) {
    const seen = shown.reduce<string | null>(
      (max, { createdAt }) => (max && max >= createdAt ? max : createdAt),
      null,
    );
    if (seen === null) return;
    withSession((token) => api.markGuestbookSeen(token, seen)).catch(() => {});
  }

  // before가 없으면 처음부터, 있으면 그 글 앞의 글을 이어 붙인다
  function load(before?: number): Promise<void> {
    const request = ++latest.current;
    return withSession((token) => fetchPage(token, before)).then(
      (page) => {
        if (request !== latest.current) return;
        setEntries((shown) =>
          before === undefined
            ? page.entries
            : [...(shown ?? []), ...page.entries],
        );
        setMore(page.more);
        if (page.friend !== undefined) setFriend(page.friend);
        setNow(Date.now());
        setError(null);
        // 「더 보기」로 받은 앞 글은 첫 쪽보다 이르다
        if (room === null && before === undefined) markSeen(page.entries);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (request === latest.current && !isUnauthenticated(caught))
          setError(loadError(caught, room));
      },
    );
  }

  // 처음 열 때 받고, 내 방명록은 화면이 다시 보일 때마다 첫 쪽부터 다시 받는다(글쓴이의 방에서 그 이웃을 차단하고 돌아오면 그 글이 빠진다).
  // 손님으로 본 방명록은 차단해도 글이 그대로라 처음 한 번만 받는다
  const focused = useIsFocused();
  const loadFirst = useEffectEvent(() => {
    if (guest && entries !== null) return;
    void load();
  });
  useEffect(() => {
    if (focused) loadFirst();
  }, [focused]);

  async function loadMore() {
    const last = entries?.at(-1);
    if (!last) return;
    setLoadingMore(true);
    await load(last.id);
    setLoadingMore(false);
  }

  // 남긴 글을 목록 맨 위에 두고 그리로 올라간다. 남기면 null, 못 남기면 입력 칸에 보일 문구다
  async function write(body: string, secret: boolean): Promise<string | null> {
    if (room === null) return null;
    try {
      const entry = await withSession((token) =>
        api.writeGuestbook(token, room, body, secret),
      );
      setEntries((shown) => [entry, ...(shown ?? [])]);
      setNow(Date.now());
      scroll.current?.scrollTo({ y: 0 });
      return null;
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어가서 보일 문구가 없다
      if (isUnauthenticated(caught)) return '';
      // 동의하지 않은 판이 있으면 내 정보를 다시 받아 닉네임·이용 규칙 화면으로 간다.
      // 앱에 든 판이 서버보다 옛것이면 화면이 바뀌지 않아 업데이트 안내가 남는다
      if (caught instanceof ApiError && caught.code === 'rules-required')
        await reloadMe().catch(() => {});
      // 그 사이 친구가 끊겼으면 비밀글 체크를 거둔다
      if (caught instanceof ApiError && caught.code === 'not-friends')
        setFriend(false);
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
    const drop = () =>
      setEntries((shown) => shown?.filter(({ id }) => id !== entry.id) ?? null);
    try {
      await withSession((token) => api.deleteGuestbookEntry(token, entry.id));
      drop();
    } catch (caught) {
      // 다른 기기에서나 방 주인이 먼저 지웠으면 목록에서 빼기만 한다
      if (caught instanceof ApiError && caught.status === 404) drop();
      else if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    }
  }

  // 주인은 차단한 이웃의 글이 빠진 목록을 다시 받는다. 손님이 보는 이 방의 글은 방 주인과의 일이라 그대로다
  function blocked({ name }: MenuMember) {
    if (guest)
      setNotice(
        `${name} 님을 차단했어요. 이 방명록은 방 주인의 것이라 글은 그대로 보여요.`,
      );
    else void load();
  }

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

        {more && (
          <Pressable
            accessibilityRole="button"
            aria-disabled={loadingMore}
            disabled={loadingMore}
            onPress={() => void loadMore()}
            style={({ pressed }) => [
              styles.quietButton,
              loadingMore && styles.disabled,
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
                onPress={() => void load()}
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

type EntryRowProps = {
  entry: GuestbookEntryView;
  now: number;
  // 쓴 사람의 모습·닉네임을 누르면 그 사람의 방으로 간다
  onOpen: () => void;
  // 지울 수 없는 글(남의 글, 글을 볼 수 없는 비밀글)이면 null이다
  onRemove: (() => void) | null;
  // 내 글이면 메뉴가 없어 null이다
  onMore: (() => void) | null;
};

// 글 한 줄. 왼쪽에 쓴 사람의 모습, 오른쪽 위에 닉네임·(비밀글이면 자물쇠)·쓴 때·휴지통·「⋯」, 그 아래 크림색 말풍선에 글을 둔다.
// 글을 볼 수 없는 비밀글은 말풍선 대신 「비밀글이에요」 자리다. 모습과 닉네임을 누르면 그 사람의 방으로 간다(화면 읽기 프로그램에는 모습 버튼 하나로 알린다)
function EntryRow({ entry, now, onOpen, onRemove, onMore }: EntryRowProps) {
  const name = entry.nickname ?? NO_NAME;
  return (
    <View style={local.entry}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={entry.mine ? '내 방 가기' : `${name}의 방 가기`}
        onPress={onOpen}
        style={local.art}
      >
        <PixelArt grid={avatarWithPet(entry.avatar)} cell={1} />
      </Pressable>
      <View style={local.entryText}>
        <View style={local.meta}>
          <Text style={local.name} onPress={onOpen}>
            {name}
          </Text>
          {entry.secret && entry.body !== null && (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="비밀글"
            >
              <PixelArt grid={LOCK} cell={2} />
            </View>
          )}
          <Text style={local.time}>{timeAgo(entry.createdAt, now)}</Text>
          {onRemove && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name}의 글 지우기`}
              onPress={onRemove}
              hitSlop={10}
            >
              <PixelArt grid={TRASH} cell={2} />
            </Pressable>
          )}
          {onMore && (
            <MoreButton
              label={`${name}의 글 메뉴`}
              onPress={onMore}
              style={local.more}
            />
          )}
        </View>
        {/* 말풍선의 왼쪽 위 모서리만 덜 둥글게 해 쓴 사람 쪽을 가리킨다 */}
        {entry.body === null ? (
          <View style={[local.say, local.hidden]}>
            <PixelArt grid={LOCK} cell={2} />
            <Text style={local.hiddenText}>비밀글이에요</Text>
          </View>
        ) : (
          <View style={local.say}>
            <Text style={local.sayText}>{entry.body}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

type ComposerProps = {
  // 남기면 null, 못 남기면 보일 문구다(빈 문구면 보일 것이 없다)
  onSend: (body: string, secret: boolean) => Promise<string | null>;
  // 방 주인과 친구면 「비밀글」 체크를 둔다
  friend: boolean;
  bottom: number;
};

// 화면 아래 떠 있는 판. 「방명록 남기기」 제목, 글 입력 칸, (친구 방이면) 「비밀글」 체크와 남은 글자 수, 「남기기」 버튼. 입력은 이 안에서만 다시 그린다.
// 비밀글 체크는 남긴 뒤에도 그대로 둔다(저절로 풀리면 다음 글이 모르는 사이 모두에게 보일 수 있다)
function Composer({ onSend, friend, bottom }: ComposerProps) {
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
  entry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  // 도트 캐릭터는 밝은 보라 상자 위에 그린다
  art: {
    padding: 4,
    borderRadius: 10,
    backgroundColor: colors.artBackdrop,
  },
  entryText: {
    flex: 1,
    gap: 6,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.text,
  },
  // 휴지통(18×20dp)과 같은 높이로 둔다
  more: {
    height: 20,
  },
  time: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  say: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderTopLeftRadius: 4,
    backgroundColor: colors.cream,
  },
  sayText: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: colors.onPrimary,
  },
  // 글을 볼 수 없는 비밀글. 말풍선 자리를 흐린 바탕으로 남긴다
  hidden: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
  },
  hiddenText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 23,
    color: colors.muted,
  },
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
