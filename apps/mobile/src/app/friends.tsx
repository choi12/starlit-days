// 친구 화면. 「이웃」 탭의 「친구」 버튼으로 연다. 받은 신청(받아 주기·거절), 친구(오늘 창문 불빛, 모습 상자 안 「⋯」에 친구 끊기·신고하기·차단하기),
// 보낸 신청(「신청했어요」·취소)을 차례로 보이고, 모습·닉네임을 누르면 그 사람의 방(방 열쇠)이 열린다.
// 보일 때마다 다시 받고, 받으면 「친구」 버튼과 「이웃」 탭 아이콘의 점을 지우고 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다
import { avatarWithPet, friendWindow } from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { type MenuMember, MemberMenu } from '../blocks/member-menu';
import { MoreButton } from '../blocks/more-button';
import * as api from '../friends/api';
import { useFriendNews } from '../friends/friend-news-context';
import { friendLimitMessage } from '../friends/messages';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const LIT = friendWindow(true);
const DARK = friendWindow(false);
// 닉네임이 생기기 전에 들어와 아직 짓지 않은 회원을 부르는 이름
const NO_NAME = '이웃';

const openRoom = (roomKey: string) =>
  router.push({ pathname: '/rooms/[key]', params: { key: roomKey } });

// 신청이 그사이 사라졌으면(상대가 취소, 다른 기기에서 처리) 404다
const isGone = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

export default function FriendsScreen() {
  const { withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  const insets = useSafeAreaInsets();
  const [friends, setFriends] = useState<api.Friends | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 처리 중인 신청 번호. 그동안 신청 버튼을 모두 막는다
  const [busy, setBusy] = useState<number | null>(null);
  const [menu, setMenu] = useState<MenuMember | null>(null);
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

  // 받아 준 신청은 친구 목록으로 옮겨 가고 창문 불빛이 있어 다시 받는다
  const accept = (id: number) =>
    handle(id, (token) => api.acceptRequest(token, id), load);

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

  return (
    <>
      <ScrollView
        style={local.scroll}
        contentContainerStyle={[
          local.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={[styles.smallButton, local.back]}
        >
          <Text style={styles.smallButtonText}>돌아가기</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          친구
        </Text>
        <Text style={styles.note}>
          서로 받아 준 이웃이 친구가 돼요. 오늘 할 일을 끝낸 친구는 창문에 불이
          켜져요.
        </Text>

        {error && (
          <View style={local.group}>
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
            {!friends && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void load()}
                style={styles.quietButton}
              >
                <Text style={styles.quietButtonText}>다시 불러오기</Text>
              </Pressable>
            )}
          </View>
        )}

        {friends && friends.received.length > 0 && (
          <View style={local.group}>
            <Text style={local.heading} accessibilityRole="header">
              {`받은 신청 ${friends.received.length}`}
            </Text>
            {friends.received.map((r) => (
              <Member key={r.id} {...r}>
                <View style={local.actions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 받아 주기`}
                    aria-disabled={busy !== null}
                    disabled={busy !== null}
                    onPress={() => void accept(r.id)}
                    style={[
                      styles.smallButton,
                      local.accept,
                      busy !== null && styles.disabled,
                    ]}
                  >
                    <Text style={[styles.smallButtonText, local.acceptText]}>
                      받아 주기
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 거절`}
                    aria-disabled={busy !== null}
                    disabled={busy !== null}
                    onPress={() => void reject(r.id)}
                    style={[
                      styles.smallButton,
                      busy !== null && styles.disabled,
                    ]}
                  >
                    <Text style={styles.smallButtonText}>거절</Text>
                  </Pressable>
                </View>
              </Member>
            ))}
          </View>
        )}

        {friends && (
          <View style={local.group}>
            <Text style={local.heading} accessibilityRole="header">
              {`친구 ${friends.friends.length}`}
            </Text>
            {friends.friends.length === 0 && (
              <Text style={styles.body}>
                아직 친구가 없어요. 이웃 방에서 「친구 신청」을 누르고 상대가
                받아 주면 친구가 돼요.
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

        {friends && friends.sent.length > 0 && (
          <View style={local.group}>
            <Text style={local.heading} accessibilityRole="header">
              {`보낸 신청 ${friends.sent.length}`}
            </Text>
            {friends.sent.map((r) => (
              <Member key={r.id} {...r}>
                <View style={local.actions}>
                  <Text style={styles.note}>신청했어요</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${r.nickname ?? NO_NAME} 신청 취소`}
                    aria-disabled={busy !== null}
                    disabled={busy !== null}
                    onPress={() => void cancel(r.id)}
                    style={[
                      styles.smallButton,
                      busy !== null && styles.disabled,
                    ]}
                  >
                    <Text style={styles.smallButtonText}>취소</Text>
                  </Pressable>
                </View>
              </Member>
            ))}
          </View>
        )}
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

type MemberProps = {
  avatar: api.Friend['avatar'];
  nickname: string | null;
  roomKey: string;
  // true면 닉네임 오른쪽에 children을 한 줄로, 아니면 닉네임 아래에 둔다(좁은 화면에서 신청 버튼 둘이 닉네임을 밀어내지 않게)
  row?: boolean;
  // 넘기면 모습 상자 안 오른쪽 위에 「⋯」을 둔다(소식 화면의 응원한 이웃과 같은 자리. 8자 닉네임이 320dp 화면에서 밀려나지 않게)
  onMenu?: () => void;
  children: ReactNode;
};

// 모습 상자와 닉네임 한 줄. 모습·닉네임을 누르면 그 사람의 방이 열린다
function Member({
  avatar,
  nickname,
  roomKey,
  row,
  onMenu,
  children,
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
      <View style={row ? local.side : local.stack}>
        <Text style={local.name} onPress={open}>
          {name}
        </Text>
        {children}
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
  back: {
    alignSelf: 'flex-start',
  },
  group: {
    gap: 12,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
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
