// 이웃 방 화면. 「이웃」 탭 건물에서 이웃 창문을 누르면 칸 번호로, 소식·방명록에서 이웃의 모습·닉네임을 누르면 방 열쇠로 열린다.
// 주인이 꾸민 방에 내 사람·펫이 손님으로 서 있고,
// 위에 돌아가기와 「응원하기」 버튼(강조 색과 하트), 그 아래 왼쪽에 주인 메뉴 「⋯」(차단하기)와 친구 버튼, 오른쪽에 「방명록」 버튼, 아래 가운데에 주인 닉네임 리본을 둔다.
// 응원은 방 주인의 하루에 한 번이고, 하면 손님 펫이 하트를 띄운다. 친구 버튼은 주인과의 사이에 따라 「친구 신청」·「신청했어요」·「받아 주기」·「친구」이고
// 신청했어요·친구는 누를 수 없다. 주인을 차단하면 연 화면으로 돌아간다
import {
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  friendIcon,
} from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { type MenuMember, MemberMenu } from '../blocks/member-menu';
import { MoreButton } from '../blocks/more-button';
import type { FriendRelation } from '../friends/api';
import { friendLimitMessage } from '../friends/messages';
import {
  GuestbookButton,
  belowGuestbookButton,
} from '../guestbook/guestbook-button';
import { HEART, MAX_SCENE_WIDTH, fitScene } from '../room/scene';
import { HUD_HEIGHT, HUD_TOP, hud, hudInset } from '../ui/hud';
import { useReduceMotion } from '../ui/motion';
import { PixelArt } from '../ui/pixel-art';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';
import * as api from './api';
import { NameRibbon } from './name-ribbon';
import { VisitScene } from './visit-scene';

// 화면 아래에서 이름 리본까지(안전 영역 위)
const RIBBON_BOTTOM = 24;
const FRIEND_ICON = friendIcon();
// 주인과의 사이마다 친구 버튼의 글자. 신청했어요·친구는 누를 수 없다
const FRIEND_BUTTON: Record<FriendRelation, string> = {
  none: '친구 신청',
  sent: '신청했어요',
  received: '받아 주기',
  friends: '친구',
};

// 칸으로 연 방은 그 칸의 이웃이 바뀌었거나(다른 기기에서 이웃 바꾸기) 탈퇴했으면, 열쇠로 연 방은 탈퇴했거나 어느 쪽이든 차단했으면 404다
function visitError(error: unknown, room: api.RoomTarget): string {
  if (!(error instanceof ApiError && error.status === 404))
    return errorMessage(error);
  return 'slot' in room
    ? '이 이웃은 이제 건물에 없어요. 건물로 돌아가 다시 골라 주세요.'
    : '이 이웃의 방은 지금 열 수 없어요.';
}

type Props = {
  // 건물 칸 번호나 방 열쇠
  room: api.RoomTarget;
};

export function VisitScreen({ room: target }: Props) {
  const { me, withSession } = useAuth();
  const [room, setRoom] = useState<api.NeighborRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 응원한 차례 번호(늘면 장면이 하트를 띄운다)와 보내는 중인지
  const [cheer, setCheer] = useState(0);
  const [sending, setSending] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [menu, setMenu] = useState<MenuMember | null>(null);
  // 화면 크기. 재기 전에는 방을 그리지 않는다
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const width = size ? Math.min(size.width, MAX_SCENE_WIDTH) : 0;
  const height = size?.height ?? 0;
  const inset = hudInset(insets.top);
  const fit = useMemo(
    () => (width > 0 ? fitScene(width, height, inset) : null),
    [width, height, inset],
  );

  function load() {
    return withSession((token) => api.visitNeighbor(token, target)).then(
      (next) => {
        setRoom(next);
        setError(null);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (!isUnauthenticated(caught)) setError(visitError(caught, target));
      },
    );
  }

  const loadRoom = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    loadRoom();
  }, []);

  async function sendCheer() {
    setSending(true);
    try {
      await withSession((token) => api.cheerNeighbor(token, target));
      setRoom((now) => now && { ...now, cheered: true });
      setCheer((n) => n + 1);
      setError(null);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(visitError(caught, target));
    } finally {
      setSending(false);
    }
  }

  // 신청과 받아 주기는 같은 요청이다. 상대도 나에게 신청했으면 바로 친구가 된다
  async function sendFriendRequest() {
    setRequesting(true);
    try {
      const { status } = await withSession((token) =>
        api.requestFriend(token, target),
      );
      setRoom((now) => now && { ...now, friend: status });
      setError(null);
    } catch (caught) {
      if (!isUnauthenticated(caught))
        setError(friendLimitMessage(caught) ?? visitError(caught, target));
    } finally {
      setRequesting(false);
    }
  }

  const placed = ROOM_ITEM_KINDS.filter((kind) =>
    room?.items.some((item) => item.kind === kind),
  ).map((kind) => ROOM_ITEM_NAMES[kind]);
  const cheered = room?.cheered ?? false;
  const friend = room?.friend ?? 'none';
  const canRequest = friend === 'none' || friend === 'received';
  // 닉네임이 생기기 전에 들어온 이웃이 아직 짓지 않았으면 「이웃」이라 부른다
  const name = room?.nickname ?? '이웃';
  const owner = room && `${name}의 방`;

  return (
    <View
      testID="visit-screen"
      style={hud.screen}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize((now) =>
          now?.width === layout.width && now.height === layout.height
            ? now
            : { width: layout.width, height: layout.height },
        )
      }
    >
      {/* 밝은 벽 위라 상태 표시줄 글자를 어둡게 한다. 다른 화면으로 가면 빠지면서 루트의 밝은 글자로 돌아간다 */}
      {focused && <StatusBar style="dark" />}
      {fit && (
        <View style={[hud.column, { width, height }]}>
          <VisitScene
            {...fit}
            label={
              placed.length > 0
                ? `${owner ?? '이웃의 방'}. 이웃과 이웃의 펫, 손님으로 온 내 캐릭터와 펫이 있다. 놓인 물건은 ${placed.join(', ')}`
                : `${owner ?? '이웃의 방'}. 이웃과 이웃의 펫, 손님으로 온 내 캐릭터와 펫이 있다`
            }
            owner={room}
            guest={me?.avatar ?? null}
            cheer={cheer}
            animate={focused && !reduce}
          />

          <View style={[hud.bar, { top: insets.top + HUD_TOP }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.back()}
              style={hud.pill}
            >
              <Text style={hud.count}>돌아가기</Text>
            </Pressable>
            {room && (
              <Pressable
                accessibilityRole="button"
                aria-disabled={cheered || sending}
                disabled={cheered || sending}
                onPress={() => void sendCheer()}
                // 응원하기 전에는 강조 색으로 눈에 띄게, 한 뒤에는 다른 버튼과 같은 바탕에 하트만 남긴다
                style={[hud.pill, !cheered && local.cheer]}
              >
                <PixelArt grid={HEART} cell={2} />
                <Text style={[hud.count, !cheered && local.cheerText]}>
                  {cheered ? '응원했어요' : '응원하기'}
                </Text>
              </Pressable>
            )}
          </View>

          {room && (
            <MoreButton
              label={`${name} 메뉴`}
              color={colors.cream}
              onPress={() => setMenu({ name, target })}
              style={[hud.pill, local.more, { top: inset }]}
            />
          )}
          {room && (
            <Pressable
              accessibilityRole="button"
              aria-disabled={!canRequest || requesting}
              disabled={!canRequest || requesting}
              onPress={() => void sendFriendRequest()}
              style={[hud.pill, local.friend, { top: inset }]}
            >
              <PixelArt grid={FRIEND_ICON} cell={2} />
              <Text style={hud.count}>{FRIEND_BUTTON[friend]}</Text>
            </Pressable>
          )}
          {room && (
            <GuestbookButton
              top={inset}
              onPress={() =>
                router.push(
                  'slot' in target
                    ? {
                        pathname: '/guestbook/[slot]',
                        params: {
                          slot: String(target.slot),
                          owner: room.nickname ?? '',
                        },
                      }
                    : {
                        pathname: '/rooms/[key]/guestbook',
                        params: {
                          key: target.roomKey,
                          owner: room.nickname ?? '',
                        },
                      },
                )
              }
            />
          )}
          {room && (
            <NameRibbon
              nickname={room.nickname}
              bottom={insets.bottom + RIBBON_BOTTOM}
            />
          )}

          {error && (
            <View
              style={[
                hud.notice,
                { top: room ? belowGuestbookButton(inset) : inset },
              ]}
            >
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
              {!room && (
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
        </View>
      )}
      {/* 차단한 이웃은 건물·소식·내 방명록에서 빠진다. 건물 탭은 보일 때마다 다시 받는다 */}
      <MemberMenu
        member={menu}
        onClose={() => setMenu(null)}
        onBlocked={() => router.back()}
      />
    </View>
  );
}

const local = StyleSheet.create({
  cheer: { backgroundColor: colors.accent },
  // 「방명록」 버튼과 같은 줄 왼쪽의 네모 버튼
  more: {
    position: 'absolute',
    left: 16,
    width: HUD_HEIGHT,
    paddingHorizontal: 0,
  },
  cheerText: { color: colors.onAccent },
  // 「⋯」 바로 오른쪽
  friend: {
    position: 'absolute',
    left: 16 + HUD_HEIGHT + 8,
  },
});
