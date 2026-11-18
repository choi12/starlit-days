// 로그인한 회원의 하단 탭(「오늘」·「내 방」·「이웃」). 앱이 직접 그리는 자바스크립트 탭이라 세 플랫폼이 같게 보인다.
// 본 적 없는 친구 소식이 있으면 「이웃」 탭 아이콘에 소식 버튼과 같은 빨간 점을 겹친다
import { newsDot } from '@starlit-days/pixel-art';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, StyleSheet, View } from 'react-native';
import { useFriendNews } from '../../friends/friend-news-context';
import { PixelArt } from '../../ui/pixel-art';
import { ListIcon, SproutIcon, WindowIcon } from '../../ui/tab-icons';
import { colors, fonts } from '../../ui/styles';

const DOT = newsDot();

const TAB_COUNT = 3;
// iOS는 탭 버튼을 button 역할로 두고 위치를 「오늘, tab, 1 of 2」처럼 영어로 읽힌다. 한국어로 바꿔 둔다
// (Android·웹은 tab 역할이라 화면 읽기 프로그램이 위치를 알아서 읽는다)
const iosTabLabel = (title: string, position: number) =>
  Platform.OS === 'ios'
    ? `${title}, 탭, ${TAB_COUNT}개 중 ${position}번째`
    : undefined;

export default function TabsLayout() {
  const [friendNews] = useFriendNews();
  // 새 소식은 탭 이름 뒤에 붙여 읽힌다. Android·웹은 이름을 따로 주지 않으면 제목만 읽는다
  const neighborsTitle = friendNews ? '이웃, 새 친구 소식 있음' : '이웃';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopWidth: 0,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.body,
          fontSize: 12,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '오늘',
          tabBarAccessibilityLabel: iosTabLabel('오늘', 1),
          tabBarIcon: ({ color, size }) => (
            <ListIcon color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="room"
        options={{
          title: '내 방',
          tabBarAccessibilityLabel: iosTabLabel('내 방', 2),
          tabBarIcon: ({ color, size }) => (
            <SproutIcon color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="neighbors"
        options={{
          title: '이웃',
          tabBarAccessibilityLabel:
            iosTabLabel(neighborsTitle, 3) ??
            (friendNews ? neighborsTitle : undefined),
          tabBarIcon: ({ color, size }) => (
            <View>
              <WindowIcon color={color} size={size} />
              {friendNews && (
                <View testID="neighbors-tab-dot" style={local.dot}>
                  <PixelArt grid={DOT} cell={2} />
                </View>
              )}
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const local = StyleSheet.create({
  // 창문 선 아이콘 오른쪽 위 모서리에 조금 겹친다
  dot: {
    position: 'absolute',
    top: -2,
    right: -4,
  },
});
