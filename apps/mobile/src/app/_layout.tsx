// 앱 전체 화면 흐름(스택)을 정하는 루트 레이아웃
import { Stack } from 'expo-router';

export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
