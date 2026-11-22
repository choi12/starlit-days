// 「이웃」 탭. 화면 전체에 내 창문과 이웃 창문이 있는 높은 건물을 그리고, 위에 불 켜진 이웃 창문 수와 이웃 바꾸기 버튼(확인 창을 거친다)을 둔다.
// 받은 건물 응답의 친구 소식으로 하단 「친구」 탭 아이콘의 점을 고친다.
// 탭으로 올 때마다 다시 받아 오늘 할 일을 끝낸 이웃의 창문에 불을 켠다. 이웃 창문을 누르면 그 이웃 방으로, 내 창문을 누르면 「내 방」 탭으로 간다
import {
  BUILDING_NEIGHBORS,
  buttonIcon,
  windowPane,
} from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { confirm } from '../../ui/confirm';
import { errorMessage } from '../../auth/messages';
import { useFriendNews } from '../../friends/friend-news-context';
import * as api from '../../neighbors/api';
import { BuildingScene, fitBuilding } from '../../neighbors/scene';
import { MAX_SCENE_WIDTH } from '../../room/scene';
import { HUD_HEIGHT, HUD_TOP, hud, hudInset } from '../../ui/hud';
import { useReduceMotion } from '../../ui/motion';
import { PixelArt } from '../../ui/pixel-art';
import { colors, styles } from '../../ui/styles';
import { Text } from '../../ui/text';
import { HelpDot } from '../../ui/help-dot';
import {
  HelpBackdrop,
  TAIL_H,
  TipBold,
  TipBubble,
  TipText,
} from '../../ui/tip-bubble';
import { useTutorialTarget } from '../../tutorial/tutorial-targets';

const WINDOW_ICON = windowPane('on', 7, 8);
// 건물을 받기 전에는 모든 창문을 꺼진 채로 그린다. 그릴 때마다 배경을 다시 만들지 않게 같은 배열을 쓴다
const ICON_REFRESH = buttonIcon('refresh', colors.onPrimary);
const ALL_OFF: readonly boolean[] =
  Array<boolean>(BUILDING_NEIGHBORS).fill(false);

export default function NeighborsScreen() {
  const { withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  const [building, setBuilding] = useState<api.Building | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // 누른 이웃 창문(이름표를 띄운다)과 창문 수 설명
  const [picked, setPicked] = useState<number | null>(null);
  const [countHelp, setCountHelp] = useState(false);
  // 튜토리얼이 가리키는 창문 수 상자
  const windowsTarget = useTutorialTarget('windows');
  // 탭 바를 뺀 화면 크기. 재기 전에는 건물을 그리지 않는다
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const focused = useIsFocused();
  // 다른 탭이나 화면으로 옮기면 설명을 닫는다(돌아왔을 때 떠 있지 않게)
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [wasFocused, setWasFocused] = useState(focused);
  if (wasFocused !== focused) {
    setWasFocused(focused);
    if (!focused) setCountHelp(false);
  }
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  // 늦게 온 앞 응답(탭으로 다시 와서 받은 것과 이웃 바꾸기)을 버린다
  const latest = useRef(0);
  const width = size ? Math.min(size.width, MAX_SCENE_WIDTH) : 0;
  const height = size?.height ?? 0;
  const inset = hudInset(insets.top);
  const fit = useMemo(
    () => (width > 0 ? fitBuilding(width, height, inset) : null),
    [width, height, inset],
  );

  function receive(
    call: (token: string) => Promise<api.Building>,
  ): Promise<void> {
    const request = ++latest.current;
    return withSession(call).then(
      (next) => {
        if (request !== latest.current) return;
        setBuilding(next);
        setFriendNews(next.friends);
        setError(null);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (request === latest.current && !isUnauthenticated(caught)) {
          setError(errorMessage(caught));
        }
      },
    );
  }

  const load = () => receive(api.fetchBuilding);

  // 지금 이웃은 되찾을 수 없어서 확인한 뒤 바꾼다
  async function refresh() {
    const ok = await confirm(
      '이웃을 바꿀까요?',
      '새 이웃으로 건물을 다시 채워요. 지금 이웃은 다시 찾을 수 없어요.',
      '바꾸기',
    );
    if (!ok) return;
    setRefreshing(true);
    try {
      await receive(api.refreshNeighbors);
    } finally {
      setRefreshing(false);
    }
  }

  // 탭으로 올 때마다 받는다(그사이 이웃이 할 일을 끝냈으면 창문이 켜져 있다)
  const loadBuilding = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    if (focused) loadBuilding();
  }, [focused]);

  const lights = useMemo(
    () =>
      building
        ? building.neighbors.map((neighbor) => neighbor && neighbor.lit)
        : ALL_OFF,
    [building],
  );
  const mine = building?.mine.lit ?? false;
  const neighbors = lights.filter((state) => state !== null).length;
  const lit = lights.filter((state) => state === true).length;
  const count =
    neighbors > 0 ? `불 켜진 이웃 창문 ${lit}개 / ${neighbors}개` : '이웃 없음';

  return (
    <View
      testID="neighbors-screen"
      style={hud.screen}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize((now) =>
          now?.width === layout.width && now.height === layout.height
            ? now
            : { width: layout.width, height: layout.height },
        )
      }
    >
      {fit && (
        <View style={[hud.column, { width, height }]}>
          <BuildingScene
            {...fit}
            label={
              building
                ? `내 창문과 이웃 창문이 있는 건물. ${count}, 내 창문 ${mine ? '켜짐' : '꺼짐'}`
                : '내 창문과 이웃 창문이 있는 건물'
            }
            mine={mine}
            neighbors={lights}
            // 다른 탭에 있을 때는 멈춘다
            animate={focused && !reduce}
            // 받기 전에는 어느 창문에 이웃이 사는지 몰라 누를 수 없다. 누르면 이름표를 띄우고(다시 누르면 닫는다), 이름표의 「놀러 가기」로 간다
            onNeighbor={
              building
                ? (slot) => {
                    setCountHelp(false);
                    setPicked((now) => (now === slot ? null : slot));
                  }
                : undefined
            }
            selected={
              picked !== null && building?.neighbors[picked]
                ? {
                    slot: picked,
                    nickname: building.neighbors[picked].nickname,
                    avatar: building.neighbors[picked].avatar,
                    lit: building.neighbors[picked].lit,
                  }
                : null
            }
            onVisit={(slot) => {
              setPicked(null);
              router.push({
                pathname: '/visit/[slot]',
                params: { slot: String(slot) },
              });
            }}
            onMine={building ? () => router.navigate('/') : undefined}
          />

          <View style={[hud.bar, { top: insets.top + HUD_TOP }]}>
            {building ? (
              <Pressable
                ref={windowsTarget}
                accessibilityRole="button"
                accessibilityLabel={count}
                accessibilityHint="누르면 창문 설명을 보여요"
                onPress={() => {
                  setPicked(null);
                  setCountHelp((open) => !open);
                }}
                style={({ pressed }) => [hud.pill, pressed && hud.pillPressed]}
              >
                <PixelArt grid={WINDOW_ICON} cell={2} />
                <Text style={hud.count}>
                  {neighbors > 0 ? `${lit}/${neighbors}` : '이웃 없음'}
                </Text>
                <HelpDot />
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable
              accessibilityRole="button"
              aria-disabled={refreshing}
              disabled={refreshing}
              onPress={() => void refresh()}
              style={({ pressed }) => [
                hud.pill,
                local.refresh,
                refreshing && styles.disabled,
                pressed && local.refreshPressed,
              ]}
            >
              <PixelArt grid={ICON_REFRESH} cell={2} />
              <Text style={[hud.count, local.refreshText]}>이웃 바꾸기</Text>
            </Pressable>
          </View>

          {/* 말풍선 밖 어디를 눌러도 닫히게 화면 전체에 투명한 판을 먼저 깐다 */}
          {countHelp && <HelpBackdrop onPress={() => setCountHelp(false)} />}
          {countHelp && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="창문 설명 닫기"
              onPress={() => setCountHelp(false)}
              style={[local.help, { top: inset + TAIL_H }]}
            >
              <TipBubble tail="up" tailX={36}>
                <TipText>
                  <TipBold>불 켜진 창문</TipBold>은 오늘 할 일을 다 끝낸
                  이웃이에요. 숫자는 <TipBold>불 켜진 이웃 / 모든 이웃</TipBold>
                  이에요. <TipBold>별이 달린 창문</TipBold>이 내 방이고, 이웃
                  창문을 누르면 그 방에 놀러 갈 수 있어요.
                </TipText>
              </TipBubble>
            </Pressable>
          )}

          {error && (
            <View style={[hud.notice, { top: inset }]}>
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
              {!building && (
                <Pressable
                  accessibilityRole="button"
                  onPress={load}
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
        </View>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  // 「이웃 바꾸기」는 크림 게임 버튼처럼 눌리는 단추로 보인다
  refresh: {
    backgroundColor: colors.cream,
    borderBottomWidth: 4,
    borderBottomColor: colors.creamShadow,
  },
  refreshPressed: {
    height: HUD_HEIGHT - 4,
    marginTop: 4,
    borderBottomWidth: 0,
  },
  refreshText: {
    color: colors.onPrimary,
  },
  help: {
    position: 'absolute',
    left: 16,
    maxWidth: '72%',
  },
});
