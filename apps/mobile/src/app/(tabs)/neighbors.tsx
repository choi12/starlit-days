// 「이웃」 탭. 화면 전체에 내 창문과 이웃 창문이 있는 높은 건물을 그리고, 위에 불 켜진 이웃 창문 수와 이웃 바꾸기 버튼(확인 창을 거친다),
// 그 아래 오른쪽에 친구 화면을 여는 「친구」 버튼(본 적 없는 친구 소식이 있으면 빨간 점)을 둔다.
// 탭으로 올 때마다 다시 받아 오늘 할 일을 끝낸 이웃의 창문에 불을 켠다. 이웃 창문을 누르면 그 이웃 방으로, 내 창문을 누르면 「내 방」 탭으로 간다
import {
  BUILDING_NEIGHBORS,
  friendIcon,
  windowPane,
} from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { confirm } from '../../ui/confirm';
import { errorMessage } from '../../auth/messages';
import { useFriendNews } from '../../friends/friend-news-context';
import * as api from '../../neighbors/api';
import { BuildingScene, fitBuilding } from '../../neighbors/scene';
import { MAX_SCENE_WIDTH } from '../../room/scene';
import { HUD_TOP, hud, hudInset } from '../../ui/hud';
import { HudButton, belowHudButton } from '../../ui/hud-button';
import { useReduceMotion } from '../../ui/motion';
import { PixelArt } from '../../ui/pixel-art';
import { styles } from '../../ui/styles';
import { Text } from '../../ui/text';

const WINDOW_ICON = windowPane('on', 7, 8);
const FRIEND_ICON = friendIcon();
// 건물을 받기 전에는 모든 창문을 꺼진 채로 그린다. 그릴 때마다 배경을 다시 만들지 않게 같은 배열을 쓴다
const ALL_OFF: readonly boolean[] =
  Array<boolean>(BUILDING_NEIGHBORS).fill(false);

export default function NeighborsScreen() {
  const { withSession } = useAuth();
  const [friendNews, setFriendNews] = useFriendNews();
  const [building, setBuilding] = useState<api.Building | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // 탭 바를 뺀 화면 크기. 재기 전에는 건물을 그리지 않는다
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const focused = useIsFocused();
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
            // 받기 전에는 어느 창문에 이웃이 사는지 몰라 누를 수 없다
            onNeighbor={
              building
                ? (slot) =>
                    router.push({
                      pathname: '/visit/[slot]',
                      params: { slot: String(slot) },
                    })
                : undefined
            }
            onMine={building ? () => router.navigate('/room') : undefined}
          />

          <View style={[hud.bar, { top: insets.top + HUD_TOP }]}>
            {building ? (
              <View accessible accessibilityLabel={count} style={hud.pill}>
                <PixelArt grid={WINDOW_ICON} cell={2} />
                <Text style={hud.count}>
                  {neighbors > 0 ? `${lit}/${neighbors}` : '이웃 없음'}
                </Text>
              </View>
            ) : (
              <View />
            )}
            <Pressable
              accessibilityRole="button"
              aria-disabled={refreshing}
              disabled={refreshing}
              onPress={() => void refresh()}
              style={hud.pill}
            >
              <Text style={hud.count}>이웃 바꾸기</Text>
            </Pressable>
          </View>

          <HudButton
            top={inset}
            icon={FRIEND_ICON}
            label="친구"
            unseenLabel="친구, 새 소식 있음"
            onPress={() => router.push('/friends')}
            unseen={friendNews}
            dotTestID="friends-dot"
          />

          {error && (
            <View style={[hud.notice, { top: belowHudButton(inset) }]}>
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
              {!building && (
                <Pressable
                  accessibilityRole="button"
                  onPress={load}
                  style={styles.quietButton}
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
