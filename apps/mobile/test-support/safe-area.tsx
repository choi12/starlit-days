// 안전 영역(노치·홈 막대)을 쓰는 화면을 테스트에서 그릴 때 감싸는 공급자. 여백은 0이다
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

export function SafeArea({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>{children}</SafeAreaProvider>
  );
}
