// 하단 탭 바(내 방·이웃·할 일·친구·설정). 화면 아래에서 띄운 둥근 판(밤 남보라)이라 판 둘레로 방·건물 장면이 보인다.
// 도트 아이콘과 프리텐다드 글자로 그리고, 가운데 할 일은 판 위로 솟은 도트 동그라미(크림 표지 수첩과 연필)에 밤색 테두리를 둘러
// 판과 나누고 오늘 남은 할 일 수를 배지로 붙인다. 동그라미는 다른 탭에 있을 때 차분한 보라, 할 일 탭에 있으면 빛나는 노랑이다.
// 고른 탭은 아이콘과 이름이 크림색(할 일은 노랑)이다
import {
  coloredIcon,
  newsDot,
  roundButton,
  tabIcon,
  type TabIconName,
} from '@starlit-days/pixel-art';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTutorialTargets } from '../tutorial/tutorial-targets';
import { PixelArt } from './pixel-art';
import { colors, fonts } from './styles';
import { Text } from './text';

const ON = colors.cream;
const OFF = colors.tabOff;
const ICONS = {
  on: {} as Record<TabIconName, ReturnType<typeof tabIcon>>,
  off: {} as Record<TabIconName, ReturnType<typeof tabIcon>>,
};
for (const name of ['room', 'neighbors', 'friends', 'settings'] as const) {
  ICONS.on[name] = tabIcon(name, ON);
  ICONS.off[name] = tabIcon(name, OFF);
}
const DOT = newsDot();
// 가운데 동그라미 지름(칸)
const DISC = 26;
const CENTER_ON = roundButton(
  DISC,
  colors.accent,
  colors.accentShadow,
  2,
  colors.accentShine,
);
const CENTER_OFF = roundButton(DISC, colors.quiet, colors.quietShadow, 2);
// 동그라미를 판과 나누는 밤색 테두리(2칸)
const RING = roundButton(DISC + 4, colors.background, colors.background, 0);
const NOTEBOOK = coloredIcon('todo');
// 가운데 동그라미 칸 크기(dp)
const CENTER_CELL = 2;
const CENTER_SIZE = DISC * CENTER_CELL;
// 수첩과 연필 그림(16×16칸) 칸 크기
const NOTEBOOK_CELL = 2;
// 탭 아이콘 자리 높이(12칸 × 2)
const ICON_SIZE = 24;
export const TAB_BAR_HEIGHT = 64;
// 판을 화면 아래(안전 영역 위)에서 띄우는 높이
const FLOAT = 10;

// 탭 화면의 내용이 떠 있는 판에 가리지 않게 아래에 비울 높이(판, 띄운 높이, 안전 영역, 숨 쉴 틈)
export function useTabBarSpace(): number {
  return TAB_BAR_HEIGHT + FLOAT + useSafeAreaInsets().bottom + 12;
}

// 탭 경로 이름 → 아이콘. 가운데(할 일)는 따로 그린다
const ROUTE_ICONS: Record<string, TabIconName> = {
  index: 'room',
  neighbors: 'neighbors',
  friends: 'friends',
  settings: 'settings',
};

type Props = BottomTabBarProps & {
  // 오늘 남은 할 일 수. 아직 모르면 null이라 배지를 숨긴다
  todosLeft: number | null;
  // 친구 탭에 빨간 점을 띄울지
  friendNews: boolean;
};

export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  todosLeft,
  friendNews,
}: Props) {
  const count = state.routes.length;
  const { register } = useTutorialTargets();
  return (
    <View
      role="tablist"
      style={[local.bar, { bottom: insets.bottom + FLOAT }]}
      testID="tab-bar"
    >
      {state.routes.map((route, index) => {
        const focused = index === state.index;
        const { options } = descriptors[route.key];
        const title = options.title ?? route.name;
        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        const center = route.name === 'todos';
        const dot = route.name === 'friends' && friendNews;
        const extra = center
          ? todosLeft
            ? `, 남은 할 일 ${todosLeft}개`
            : ''
          : dot
            ? ', 새 친구 소식 있음'
            : '';
        // iOS는 탭 버튼을 button 역할로 두고 위치를 한국어로 읽힌다(Android·웹은 tab 역할이라 알아서 읽는다)
        const label =
          Platform.OS === 'ios'
            ? `${title}${extra}, 탭, ${count}개 중 ${index + 1}번째`
            : `${title}${extra}`;
        return (
          <Pressable
            key={route.key}
            role={Platform.OS === 'ios' ? 'button' : 'tab'}
            aria-selected={focused}
            accessibilityLabel={label}
            testID={`tab-${route.name}`}
            // 튜토리얼이 친구 탭을 가리킨다(가운데 할 일은 판 위로 솟은 동그라미를 가리킨다)
            ref={
              route.name === 'friends'
                ? (node) => register('friends-tab', node)
                : undefined
            }
            onPress={onPress}
            style={local.item}
          >
            {center ? (
              <View style={[local.slot, local.centerSlot]}>
                <View
                  style={local.center}
                  ref={(node) => register('todos-tab', node)}
                >
                  <View style={local.ring} pointerEvents="none">
                    <PixelArt grid={RING} cell={CENTER_CELL} />
                  </View>
                  {/* 테두리(절대 위치) 위에 그리려면 동그라미도 같은 층에 둔다(웹은 자리를 정한 것을 먼저 덮는다) */}
                  <View style={local.disc} pointerEvents="none">
                    <PixelArt
                      grid={focused ? CENTER_ON : CENTER_OFF}
                      cell={CENTER_CELL}
                    />
                  </View>
                  <View style={local.notebook} pointerEvents="none">
                    <PixelArt grid={NOTEBOOK} cell={NOTEBOOK_CELL} />
                  </View>
                  {!!todosLeft && (
                    <View style={local.badge} testID="todos-badge">
                      <Text style={local.badgeText}>{todosLeft}</Text>
                    </View>
                  )}
                </View>
              </View>
            ) : (
              <View style={local.slot}>
                <PixelArt
                  grid={ICONS[focused ? 'on' : 'off'][ROUTE_ICONS[route.name]]}
                  cell={2}
                />
                {dot && (
                  <View testID="friends-tab-dot" style={local.dot}>
                    <PixelArt grid={DOT} cell={2} />
                  </View>
                )}
              </View>
            )}
            <Text
              style={[
                local.label,
                focused && local.labelOn,
                center && focused && local.labelCenter,
              ]}
            >
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const local = StyleSheet.create({
  // 화면 아래에서 띄운 둥근 판. 장면 위에 떠서 뒤가 조금 비친다
  bar: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    borderRadius: 22,
    backgroundColor: colors.tabBarFloat,
    // 장면 위에 떠 보이게 아래로 그림자를 둔다
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 9,
    gap: 4,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: OFF,
  },
  labelOn: {
    color: ON,
  },
  labelCenter: {
    color: colors.accent,
  },
  // 아이콘 자리. 아이콘은 아래에 붙인다(12칸 아이콘과 14칸 톱니의 바닥을 맞춘다)
  slot: {
    height: ICON_SIZE,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  centerSlot: {
    width: CENTER_SIZE,
  },
  // 가운데 동그라미는 아이콘 자리에 바닥을 맞추고 판 위로 솟는다
  center: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: CENTER_SIZE,
    height: CENTER_SIZE + 2 * CENTER_CELL,
  },
  disc: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  ring: {
    position: 'absolute',
    top: -2 * CENTER_CELL,
    left: -2 * CENTER_CELL,
  },
  notebook: {
    position: 'absolute',
    top: (CENTER_SIZE - 16 * NOTEBOOK_CELL) / 2,
    left: (CENTER_SIZE - 16 * NOTEBOOK_CELL) / 2,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.tabBar,
    backgroundColor: colors.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: fonts.pixelSmall,
    fontSize: 12,
    lineHeight: 14,
    color: colors.text,
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -4,
  },
});
