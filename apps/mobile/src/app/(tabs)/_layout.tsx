// 로그인한 회원의 하단 탭(「오늘」·「내 방」·「이웃」). 앱이 직접 그리는 자바스크립트 탭이라 세 플랫폼이 같게 보인다
import { Tabs } from 'expo-router/js-tabs';
import { Platform } from 'react-native';
import { ListIcon, SproutIcon, WindowIcon } from '../../ui/tab-icons';
import { colors, fonts } from '../../ui/styles';

const TAB_COUNT = 3;
// iOS는 탭 버튼을 button 역할로 두고 위치를 「오늘, tab, 1 of 2」처럼 영어로 읽힌다. 한국어로 바꿔 둔다
// (Android·웹은 tab 역할이라 화면 읽기 프로그램이 위치를 알아서 읽는다)
const iosTabLabel = (title: string, position: number) =>
  Platform.OS === 'ios'
    ? `${title}, 탭, ${TAB_COUNT}개 중 ${position}번째`
    : undefined;

export default function TabsLayout() {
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
          tabBarAccessibilityLabel: iosTabLabel('이웃', 3),
          tabBarIcon: ({ color, size }) => (
            <WindowIcon color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
