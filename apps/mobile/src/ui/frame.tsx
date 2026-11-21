// iOS·Android의 앱 화면 틀. 휴대폰(폭 600dp 미만)은 화면 전체를 쓰고, Android 태블릿·펼친 폴드처럼 넓은 화면에서는 앱 전체(탭 바 포함)를 가운데 휴대폰 비율 상자에 담는다.
// 웹은 frame.web.tsx가 휴대폰 모양 틀에 띄운다
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { FrameSizeContext, OverlayRectContext } from './frame-context';
import { PHONE_MARGIN, phoneBox } from './frame-width';
import { colors } from './styles';

export { useFrameDimensions } from './frame-context';

// 상자는 시스템 막대와 겹치지 않아 안쪽 화면은 안전 여백 없이 그린다
const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

export function Frame({ children }: { children: ReactNode }) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available =
    window.height - insets.top - insets.bottom - 2 * PHONE_MARGIN;
  const box = phoneBox(window.width, available);
  if (!box) return children;
  const rect = {
    ...box,
    x: Math.round((window.width - box.width) / 2),
    y: Math.round(insets.top + PHONE_MARGIN + (available - box.height) / 2),
  };
  return (
    <View style={local.outside}>
      <View
        style={[
          local.box,
          { left: rect.x, top: rect.y, width: rect.width, height: rect.height },
        ]}
      >
        <SafeAreaInsetsContext.Provider value={NO_INSETS}>
          <FrameSizeContext.Provider value={box}>
            <OverlayRectContext.Provider value={rect}>
              {children}
            </OverlayRectContext.Provider>
          </FrameSizeContext.Provider>
        </SafeAreaInsetsContext.Provider>
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  outside: {
    flex: 1,
    backgroundColor: colors.frameOutside,
  },
  box: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: 28,
    backgroundColor: colors.background,
  },
});
