// 로그인한 회원의 하단 탭(「내 방」·「이웃」·「할 일」·「친구」·「설정」). 앱이 직접 그리는 자바스크립트 탭이라 세 플랫폼이 같게 보이고,
// 탭 바는 ui/tab-bar.tsx가 그린다. 가운데 할 일 탭에는 오늘 남은 할 일 수를, 본 적 없는 친구 소식이 있으면 「친구」 탭에 빨간 점을 띄운다.
// 처음 가입한 회원에게는 탭 위에 안내(tutorial/tutorial.tsx)를 띄운다
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { useFriendNews } from '../../friends/friend-news-context';
import { fetchTodoDay } from '../../todos/api';
import { useTodoDay } from '../../todos/todo-day-context';
import { TutorialOverlay } from '../../tutorial/tutorial';
import {
  type TargetNode,
  TutorialTargetsProvider,
} from '../../tutorial/tutorial-targets';
import { colors } from '../../ui/styles';
import { TabBar } from '../../ui/tab-bar';

export default function TabsLayout() {
  const { withSession } = useAuth();
  const [friendNews] = useFriendNews();
  const [day, setDay] = useTodoDay();

  // 앱은 내 방에서 시작하므로 할 일 탭을 열기 전에도 배지를 보이게 오늘 목록을 한 번 받는다
  const fetched = useRef(false);
  useEffect(() => {
    if (day || fetched.current) return;
    fetched.current = true;
    withSession((token) => fetchTodoDay(token))
      .then((today) => setDay((now) => now ?? today))
      .catch(() => undefined);
  }, [day, setDay, withSession]);

  // 할 일 탭에서 다른 날을 보는 동안에는 마지막으로 본 오늘의 남은 수를 둔다
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [left, setLeft] = useState<number | null>(null);
  if (day && day.date === day.today) {
    const now = day.todos.filter((todo) => !todo.done).length;
    if (now !== left) setLeft(now);
  }

  // 안내가 요소를 잴 때 기준으로 삼는 틀(탭 화면·탭 바·안내 덮개의 공통 조상). 잴 수 있게 납작하게 합치지 않는다
  const frame = useRef<TargetNode>(null);

  return (
    <TutorialTargetsProvider>
      <View ref={frame} collapsable={false} style={local.root}>
        <Tabs
          tabBar={(props) => (
            <TabBar {...props} todosLeft={left} friendNews={friendNews} />
          )}
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: colors.background },
          }}
        >
          <Tabs.Screen name="index" options={{ title: '내 방' }} />
          <Tabs.Screen name="neighbors" options={{ title: '이웃' }} />
          <Tabs.Screen name="todos" options={{ title: '할 일' }} />
          <Tabs.Screen name="friends" options={{ title: '친구' }} />
          <Tabs.Screen name="settings" options={{ title: '설정' }} />
        </Tabs>
        {/* 처음 가입한 회원에게 탭을 옮겨 다니며 안내한다 */}
        <TutorialOverlay frame={frame} />
      </View>
    </TutorialTargetsProvider>
  );
}

const local = StyleSheet.create({
  root: { flex: 1 },
});
