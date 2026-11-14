// 앱 전체 화면 흐름(스택)을 정하는 루트 레이아웃. 로그인 상태에 따라 들어갈 수 있는 화면을 나눈다
import { SplashScreen, Stack } from 'expo-router';
import { useEffect } from 'react';
import { AuthProvider, useAuth } from '../auth/auth-context';

// 기기에 저장한 세션 토큰을 읽을 때까지 시작 화면을 둔다
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hide();
  }, [status]);

  // 토큰을 읽는 동안에는 시작 화면 뒤에서 로그인 화면이 열린다
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'signed-in'}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'needs-signup'}>
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signed-out' || status === 'loading'}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
