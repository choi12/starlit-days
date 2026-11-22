// 앱 전체 화면 흐름(스택)을 정하는 루트 레이아웃. 로그인 상태에 따라 들어갈 수 있는 화면을 나눈다
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { AuthProvider, useAuth } from '../auth/auth-context';
import { FriendNewsProvider } from '../friends/friend-news-context';
import { TodoDayProvider } from '../todos/todo-day-context';
import { DialogHost } from '../ui/dialog';
import { useAppFonts } from '../ui/fonts';
import { Frame } from '../ui/frame';
import { colors, styles } from '../ui/styles';

// 기기에 저장한 세션 토큰을 읽을 때까지 시작 화면을 둔다
SplashScreen.preventAutoHideAsync();

// 깊은 주소(웹 새로고침, 앱 링크)로 설정 같은 화면을 바로 열면 그 아래에 탭을 깔아 「돌아가기」가 탭으로 간다
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return (
    <AuthProvider>
      {/* 웹은 넓은 브라우저에서도 앱 전체를 가운데 휴대폰 폭으로 둔다 */}
      <Frame>
        <RootNavigator />
        {/* 앱이 그리는 확인 창과 토스트. 화면들 위에 뜬다 */}
        <DialogHost />
      </Frame>
      {/* 앱은 항상 밤 바탕이라 상태 표시줄 글자를 밝게 둔다 */}
      <StatusBar style="light" />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { status } = useAuth();
  const fontsReady = useAppFonts();

  useEffect(() => {
    if (status !== 'loading' && fontsReady) SplashScreen.hide();
  }, [status, fontsReady]);

  // 웹은 글꼴을 받을 때까지 빈 밤 바탕만 둔다(iOS·Android는 처음부터 준비돼 있다).
  // 토큰을 읽는 동안에도 스택을 띄우지 않는다. 띄우면 그동안 열 수 있는 로그인 화면으로 처음 연 주소(웹 깊은 주소,
  // 앱 링크)가 바뀌고, 다 읽은 뒤에는 첫 탭으로 가서 그 주소를 잃는다. iOS·Android는 그동안 시작 화면이 가린다
  if (!fontsReady || status === 'loading') {
    return <View style={styles.screen} />;
  }

  return (
    <TodoDayProvider>
      <FriendNewsProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Protected guard={status === 'signed-in'}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="todos/new" />
            <Stack.Screen name="todos/[id]" />
            <Stack.Screen name="rules" />
            <Stack.Screen name="items" />
            <Stack.Screen name="news" />
            <Stack.Screen name="visit/[slot]" />
            <Stack.Screen name="guestbook/index" />
            <Stack.Screen name="guestbook/[slot]" />
            <Stack.Screen name="rooms/[key]/index" />
            <Stack.Screen name="rooms/[key]/guestbook" />
            <Stack.Screen name="blocks" />
            <Stack.Screen name="handle" />
          </Stack.Protected>
          {/* 처음 고를 때(needs-avatar)와 설정에서 모습을 바꿀 때(signed-in) 같은 화면이다 */}
          <Stack.Protected
            guard={status === 'needs-avatar' || status === 'signed-in'}
          >
            <Stack.Screen name="avatar" />
          </Stack.Protected>
          {/* 모습 다음 단계(needs-nickname)와 설정에서 바꿀 때(signed-in) 같은 화면이다 */}
          <Stack.Protected
            guard={status === 'needs-nickname' || status === 'signed-in'}
          >
            <Stack.Screen name="nickname" />
          </Stack.Protected>
          {/* 닉네임 다음 단계(needs-day-start)와 설정에서 바꿀 때(signed-in) 같은 화면이다 */}
          <Stack.Protected
            guard={status === 'needs-day-start' || status === 'signed-in'}
          >
            <Stack.Screen name="day-start" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'needs-signup'}>
            <Stack.Screen name="sign-up" />
          </Stack.Protected>
          {/* 관리자가 정지한 회원은 정지가 끝날 때까지 이 화면만 본다 */}
          <Stack.Protected guard={status === 'suspended'}>
            <Stack.Screen name="suspended" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'signed-out'}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
        </Stack>
      </FriendNewsProvider>
    </TodoDayProvider>
  );
}
