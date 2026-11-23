// 「친구」 탭. 「친구」(오늘 창문 불빛, 모습 상자 안 「⋯」에 친구 끊기·신고하기·차단하기),
// 「신청」(안에서 「받은 신청」 수락·거절과 「보낸 신청」 「신청했어요」·취소를 작은 탭으로 나눈다), 「찾기」(핸들 검색과 내 핸들) 세 탭으로 나누고,
// 받은 신청이 있으면 「신청」 글자 오른쪽 위에 빨간 점을 걸치며 처음 열 때 그 탭부터 연다. 모습·닉네임을 누르면 그 사람의 방(방 열쇠)이 열린다.
// 보일 때마다 다시 받고, 받으면 「친구」 탭 아이콘의 점을 지우고 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다
import { avatarWithPet, friendWindow } from '@starlit-days/pixel-art';
import {
  type Friend,
  type Friends,
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
  type HandleMatch,
  normalizeHandle,
} from '@starlit-days/shared';
import { router, useIsFocused } from 'expo-router';
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../auth/messages';
import { type MenuMember, MemberMenu } from '../../blocks/member-menu';
import { MoreButton } from '../../blocks/more-button';
import * as api from '../../friends/api';
import { useFriendNews } from '../../friends/friend-news-context';
import { handleInputProps } from '../../friends/handle-input';
import { friendLimitMessage } from '../../friends/messages';
import { PixelArt } from '../../ui/pixel-art';
import { type SegmentedTab, SegmentedTabs } from '../../ui/segmented-tabs';
import { showToast } from '../../ui/dialog';
import { useTabBarSpace } from '../../ui/tab-bar';
import { colors, fonts, styles } from '../../ui/styles';
import { Text } from '../../ui/text';

const LIT = friendWindow(true);
const DARK = friendWindow(false);
// 닉네임이 생기기 전에 들어와 아직 짓지 않은 회원을 부르는 이름
const NO_NAME = '이웃';

const openRoom = (roomKey: string) =>
  router.push({ pathname: '/rooms/[key]', params: { key: roomKey } });

// 신청이 그사이 사라졌으면(상대가 취소, 다른 기기에서 처리) 404다. 핸들 검색에서는 찾지 못한 것이다
const isGone = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

// 핸들 검색 결과. 찾은 회원과 찾은 핸들(검색한 사람이 넣은 것이라 보여도 새로 드러나지 않는다)이나 안내 문구다
type SearchResult =
  { match: HandleMatch; handle: string } | { message: string };

type Tab = 'friends' | 'requests' | 'search';
// 「신청」 탭 안의 작은 탭
type RequestTab = 'received' | 'sent';
const REQUEST_TABS: { key: RequestTab; label: string }[] = [
  { key: 'received', label: '받은 신청' },
  { key: 'sent', label: '보낸 신청' },
];

export default function FriendsScreen() {
  const { withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const [friends, setFriends] = useState<Friends | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 처리 중인 신청 번호. 그동안 신청 버튼을 모두 막는다
  const [busy, setBusy] = useState<number | null>(null);
  const [menu, setMenu] = useState<MenuMember | null>(null);
  const [tab, setTab] = useState<Tab>('friends');
  const [requestTab, setRequestTab] = useState<RequestTab>('received');
  // 여는 탭을 정했는지. 처음 받은 목록에 받은 신청이 있으면 「신청」 탭으로 옮기고, 그 전에 탭을 눌렀으면 그대로 둔다
  const opened = useRef(false);
  // 늦게 온 앞 응답을 버린다
  const latest = useRef(0);

  // 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다. 남기지 못하면 다음에 점이 한 번 더 뜰 뿐이라 알리지 않는다
  function markSeen(seen: string) {
    withSession((token) => api.markFriendsSeen(token, seen)).catch(() => {});
  }

  function load(): Promise<void> {
    const request = ++latest.current;
    return withSession(api.fetchFriends).then(
      (next) => {
        if (request !== latest.current) return;
        setFriends(next);
        setFriendNews(false);
        setError(null);
        if (!opened.current) {
          opened.current = true;
          if (next.received.length > 0) setTab('requests');
        }
        if (next.latest !== null) markSeen(next.latest);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (request === latest.current && !isUnauthenticated(caught)) {
          setError(errorMessage(caught));
        }
      },
    );
  }

  // 화면이 보일 때마다 다시 받는다. 친구 방에서 차단하고 돌아오면 그 친구가 빠진다
  const focused = useIsFocused();
  const loadFriends = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    if (focused) loadFriends();
  }, [focused]);

  // 신청 하나를 처리한다. 그사이 사라진 신청은 처리한 것과 같다. 끝나면 after로 목록을 고친다
  async function handle(
    id: number,
    call: (token: string) => Promise<void>,
    after: () => void | Promise<void>,
  ) {
    setBusy(id);
    setError(null);
    try {
      await withSession(call).catch((caught: unknown) => {
        if (!isGone(caught)) throw caught;
      });
      await after();
    } catch (caught) {
      if (!isUnauthenticated(caught))
        setError(friendLimitMessage(caught) ?? errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  // 수락한 신청은 친구 목록으로 옮겨 가고 창문 불빛이 있어 다시 받는다
  const accept = (id: number) =>
    handle(
      id,
      (token) => api.acceptRequest(token, id),
      async () => {
        await load();
        showToast('친구가 되었어요!');
      },
    );

  const drop = (list: 'received' | 'sent', id: number) =>
    setFriends(
      (now) => now && { ...now, [list]: now[list].filter((r) => r.id !== id) },
    );

  // 거절은 상대에게 알리지 않고, 되돌리려면 그 사람에게 신청하면 바로 친구가 된다
  const reject = (id: number) =>
    handle(
      id,
      (token) => api.rejectRequest(token, id),
      () => drop('received', id),
    );

  const cancel = (id: number) =>
    handle(
      id,
      (token) => api.cancelRequest(token, id),
      () => drop('sent', id),
    );

  function selectTab(next: Tab) {
    opened.current = true;
    setTab(next);
  }

  const received = friends?.received.length ?? 0;
  const tabs: SegmentedTab<Tab>[] = [
    { key: 'friends', label: '친구' },
    received > 0
      ? {
          key: 'requests',
          label: '신청',
          dot: true,
          accessibilityLabel: `신청, 받은 신청 ${received}개`,
        }
      : { key: 'requests', label: '신청' },
    { key: 'search', label: '찾기' },
  ];

  return (
    <>
      <ScrollView
        style={local.scroll}
        contentContainerStyle={[
          local.content,
          // 떠 있는 탭 판이 마지막 줄을 가리지 않게 아래를 비운다
          { paddingTop: insets.top + 16, paddingBottom: tabSpace },
        ]}
      >
        <Text style={styles.title} accessibilityRole="header">
          친구
        </Text>
        <SegmentedTabs tabs={tabs} selected={tab} onSelect={selectTab} />

        {/* 목록을 받지 못했거나 신청을 처리하지 못했으면 목록을 보이는 두 탭에서 알린다 */}
        {error && tab !== 'search' && (
          <View style={local.group}>
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
            {!friends && (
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

        {tab === 'friends' && friends && (
          <View style={local.group}>
            <Text style={styles.note}>
              친구 신청을 수락하면 친구가 돼요. 오늘 할 일을 하나라도 끝낸
              친구는 창문에 불이 켜져요.
            </Text>
            {friends.friends.length === 0 && (
              <Text style={styles.body}>
                아직 친구가 없어요. 이웃 방이나 「찾기」로 찾은 방에서 「친구
                신청」을 누르고 상대가 수락하면 친구가 돼요.
              </Text>
            )}
            {friends.friends.map((f) => {
              const name = f.nickname ?? NO_NAME;
              return (
                <Member
                  key={f.roomKey}
                  {...f}
                  row
                  onMenu={() =>
                    setMenu({ name, target: { roomKey: f.roomKey } })
                  }
                  footer={
                    // 모습·닉네임을 눌러도 가지만, 방에 갈 수 있다는 것을 버튼으로 드러낸다
                    <View style={local.actions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${name}의 방에 놀러 가기`}
                        onPress={() => openRoom(f.roomKey)}
                        style={({ pressed }) => [
                          styles.smallButton,
                          pressed && styles.smallPressed,
                        ]}
                      >
                        <Text style={styles.smallButtonText}>놀러 가기</Text>
                      </Pressable>
                    </View>
                  }
                >
                  <View
                    accessible
                    accessibilityRole="image"
                    accessibilityLabel={
                      f.lit
                        ? `${name}의 창문, 오늘 불 켜짐`
                        : `${name}의 창문, 불 꺼짐`
                    }
                  >
                    <PixelArt grid={f.lit ? LIT : DARK} cell={2} />
                  </View>
                </Member>
              );
            })}
          </View>
        )}

        {tab === 'requests' && friends && (
          <View style={local.group}>
            <View style={local.chips} accessibilityRole="tablist">
              {REQUEST_TABS.map(({ key, label }) => {
                const selected = requestTab === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    aria-selected={selected}
                    onPress={() => setRequestTab(key)}
                    style={[local.chip, selected && local.chipSelected]}
                  >
                    <Text
                      style={[
                        local.chipText,
                        selected && local.chipTextSelected,
                      ]}
                    >
                      {`${label} ${friends[key].length}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {requestTab === 'received' && friends.received.length === 0 && (
              <Text style={styles.body}>받은 신청이 없어요.</Text>
            )}
            {requestTab === 'received' &&
              friends.received.map((r) => (
                <Member key={r.id} {...r}>
                  <View style={local.actions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 수락`}
                      aria-disabled={busy !== null}
                      disabled={busy !== null}
                      onPress={() => void accept(r.id)}
                      style={({ pressed }) => [
                        styles.smallButton,
                        local.accept,
                        busy !== null && styles.disabled,
                        pressed && styles.smallPressed,
                      ]}
                    >
                      <Text style={[styles.smallButtonText, local.acceptText]}>
                        수락
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 거절`}
                      aria-disabled={busy !== null}
                      disabled={busy !== null}
                      onPress={() => void reject(r.id)}
                      style={({ pressed }) => [
                        styles.smallButton,
                        busy !== null && styles.disabled,
                        pressed && styles.smallPressed,
                      ]}
                    >
                      <Text style={styles.smallButtonText}>거절</Text>
                    </Pressable>
                  </View>
                </Member>
              ))}
            {requestTab === 'sent' && friends.sent.length === 0 && (
              <Text style={styles.body}>보낸 신청이 없어요.</Text>
            )}
            {requestTab === 'sent' &&
              friends.sent.map((r) => (
                <Member key={r.id} {...r}>
                  <View style={local.actions}>
                    <Text style={styles.note}>신청했어요</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 취소`}
                      aria-disabled={busy !== null}
                      disabled={busy !== null}
                      onPress={() => void cancel(r.id)}
                      style={({ pressed }) => [
                        styles.smallButton,
                        busy !== null && styles.disabled,
                        pressed && styles.smallPressed,
                      ]}
                    >
                      <Text style={styles.smallButtonText}>취소</Text>
                    </Pressable>
                  </View>
                </Member>
              ))}
          </View>
        )}

        {tab === 'search' && <HandleSearch />}
      </ScrollView>
      {/* 끊거나 차단하면 그 친구가 빠진 목록을 다시 받는다 */}
      <MemberMenu
        member={menu}
        onClose={() => setMenu(null)}
        onBlocked={() => void load()}
        onUnfriended={() => void load()}
      />
    </>
  );
}

// 「찾기」 탭의 핸들 검색 칸과 결과, 내 핸들. 핸들이 정확히 같은 다른 회원 한 명만 찾고, 결과를 누르면 그 방이 열려 거기서 신청한다
function HandleSearch() {
  const { me, withSession } = useAuth();
  const [text, setText] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  // 검색할 때와 글자를 고칠 때 올린다. 그사이 늦게 온 응답을 버린다
  const query = useRef(0);

  function onChange(next: string) {
    query.current++;
    setText(next);
    setResult(null);
  }

  async function onSearch() {
    const id = ++query.current;
    if (text.trim().replace(/^@/, '') === '') {
      setResult({ message: '찾을 핸들을 적어 주세요.' });
      return;
    }
    const handle = normalizeHandle(text);
    if (handle === null) {
      setResult({
        message: `핸들은 영문·숫자·밑줄(_)로 ${HANDLE_MIN_LENGTH}~${HANDLE_MAX_LENGTH}자예요.`,
      });
      return;
    }
    if (handle === me?.handle) {
      setResult({ message: '내 핸들이에요. 친구에게 알려 주세요.' });
      return;
    }
    setSearching(true);
    try {
      const match = await withSession((token) => api.findHandle(token, handle));
      if (id === query.current) setResult({ match, handle });
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (id !== query.current || isUnauthenticated(caught)) return;
      setResult({
        message: isGone(caught)
          ? '이 핸들을 쓰는 이웃을 찾지 못했어요.'
          : errorMessage(caught),
      });
    } finally {
      setSearching(false);
    }
  }

  return (
    <View style={local.group}>
      <Text style={styles.note}>
        친구의 핸들을 넣으면 그 방에 갈 수 있어요. 방에서 「친구 신청」을 눌러
        주세요.
      </Text>
      <View style={local.searchRow}>
        <TextInput
          {...handleInputProps}
          accessibilityLabel="찾을 핸들"
          value={text}
          onChangeText={onChange}
          placeholder="@핸들"
          placeholderTextColor={colors.muted}
          // 앞에 @를 붙여도 15자를 다 쓸 수 있게 한 자 더 받는다
          maxLength={HANDLE_MAX_LENGTH + 1}
          returnKeyType="search"
          onSubmitEditing={() => void onSearch()}
          style={local.input}
        />
        <Pressable
          accessibilityRole="button"
          aria-disabled={searching}
          disabled={searching}
          onPress={() => void onSearch()}
          style={({ pressed }) => [
            styles.smallButton,
            searching && styles.disabled,
            pressed && styles.smallPressed,
          ]}
        >
          <Text style={styles.smallButtonText}>찾기</Text>
        </Pressable>
      </View>
      {result && 'message' in result && (
        <Text style={styles.note} accessibilityRole="alert">
          {result.message}
        </Text>
      )}
      {/* 「놀러 가기」는 닉네임 아래에 둔다. 옆에 두면 320dp에서 8자 닉네임이 줄지 않아 버튼이 화면 밖으로 밀린다 */}
      {result && 'match' in result && (
        <Member {...result.match}>
          <Text style={styles.note}>{`@${result.handle}`}</Text>
          <View style={local.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => openRoom(result.match.roomKey)}
              style={({ pressed }) => [
                styles.smallButton,
                pressed && styles.smallPressed,
              ]}
            >
              <Text style={styles.smallButtonText}>놀러 가기</Text>
            </Pressable>
          </View>
        </Member>
      )}
      {/* 길게 눌러 복사할 수 있다. 다른 이웃에게는 보이지 않는다 */}
      {me && (
        <Text style={styles.note} selectable>
          {`내 핸들 @${me.handle} · 설정에서 바꿀 수 있어요.`}
        </Text>
      )}
    </View>
  );
}

type MemberProps = {
  avatar: Friend['avatar'];
  nickname: string | null;
  roomKey: string;
  // true면 닉네임 오른쪽에 children을 한 줄로, 아니면 닉네임 아래에 둔다(좁은 화면에서 신청 버튼 둘이 닉네임을 밀어내지 않게)
  row?: boolean;
  // 넘기면 모습 상자 안 오른쪽 위에 「⋯」을 둔다(소식 화면의 응원한 이웃과 같은 자리. 8자 닉네임이 320dp 화면에서 밀려나지 않게)
  onMenu?: () => void;
  children: ReactNode;
  // 닉네임 줄 아래에 둘 것(친구의 「놀러 가기」)
  footer?: ReactNode;
};

// 모습 상자와 닉네임 한 줄. 모습·닉네임을 누르면 그 사람의 방이 열린다
function Member({
  avatar,
  nickname,
  roomKey,
  row,
  onMenu,
  children,
  footer,
}: MemberProps) {
  const name = nickname ?? NO_NAME;
  const open = () => openRoom(roomKey);
  return (
    <View style={local.member}>
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}의 방 가기`}
          onPress={open}
          style={local.art}
        >
          <PixelArt grid={avatarWithPet(avatar)} cell={2} />
        </Pressable>
        {onMenu && (
          <MoreButton
            label={`${name} 메뉴`}
            color={colors.text}
            hitSlop={4}
            dot={3}
            onPress={onMenu}
            style={local.more}
          />
        )}
      </View>
      <View style={local.stack}>
        <View style={row ? local.side : local.stack}>
          <Text style={local.name} onPress={open}>
            {name}
          </Text>
          {children}
        </View>
        {footer}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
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
    gap: 12,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  // 작은 탭과 그 아래 목록 사이를 목록 줄 사이보다 넓게 띄운다
  chips: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  // 「신청」 탭 안의 작은 탭. 위 큰 탭(노랑)과 갈리게 고른 것은 흰 바탕이다
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.muted,
  },
  chipTextSelected: {
    color: colors.onPrimary,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // 도트 캐릭터는 밝은 보라 상자 위에 그린다
  art: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: colors.artBackdrop,
  },
  side: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stack: {
    flex: 1,
    gap: 8,
  },
  name: {
    flexShrink: 1,
    flexGrow: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accept: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentShadow,
  },
  acceptText: {
    color: colors.onAccent,
  },
  // 모습 상자 안 오른쪽 위의 작은 메뉴 버튼(바탕 없이 흰 점 셋). 캐릭터는 왼쪽, 펫은 아래라 그 자리가 비어 있다
  more: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 24,
    height: 18,
  },
});
