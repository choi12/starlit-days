// 웹의 앱 화면 틀. 넓은 브라우저에서는 앱 전체(탭 바 포함)를 390×844 화면의 일반 휴대폰 모양 틀로 가운데 띄우고, 창이 작으면 틀째로 줄인다.
// 화면 크기가 늘 같아 어느 창에서나 앱 구성이 같다. 애플 제품만의 모양(노치·다이내믹 아일랜드·버튼)은 그리지 않는다(App Store 마케팅 지침).
// 좁은 화면(휴대폰 브라우저)은 틀 없이 화면 전체다
import { type ReactNode, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  PHONE_BEZEL,
  PHONE_HEIGHT,
  PHONE_WIDTH,
  phoneScale,
} from './frame-width';
import { FrameSizeContext, OverlayHostContext } from './frame-context';
import { colors } from './styles';

export { useFrameDimensions } from './frame-context';

// 둥근 모서리에 위 버튼과 아래 탭 바가 잘리지 않게 휴대폰처럼 비우는 자리
const PHONE_INSETS = { top: 20, bottom: 14, left: 0, right: 0 };
const SCREEN_RADIUS = 40;
const BODY_WIDTH = PHONE_WIDTH + 2 * PHONE_BEZEL;
const BODY_HEIGHT = PHONE_HEIGHT + 2 * PHONE_BEZEL;
// 줄여 보여도 앱은 늘 이 크기로 그린다
const SCREEN = { width: PHONE_WIDTH, height: PHONE_HEIGHT };

// 틀이 생기거나 없어져도(창 폭이 600을 넘나들게 바꿀 때) 앱을 다시 마운트하지 않게(쓰던 글·열린 창을 잃는다) 늘 같은 요소로 감싸고
// 스타일과 값만 바꾼다
export function Frame({ children }: { children: ReactNode }) {
  const scale = phoneScale(useWindowDimensions());
  const insets = useSafeAreaInsets();
  // 고르기 창을 그릴 겹침 층. 화면 맨 위에 빈 채로 두어 누르기는 아래 화면으로 지나간다
  const [host, setHost] = useState<HTMLElement | null>(null);
  const framed = scale !== null;
  return (
    <View style={framed ? local.outside : local.fill}>
      {/* 줄인 몸체가 차지하는 자리. 몸체는 원래 크기로 그린 뒤 가운데를 기준으로 줄인다 */}
      <View
        style={
          framed
            ? { width: BODY_WIDTH * scale, height: BODY_HEIGHT * scale }
            : local.fill
        }
      >
        <View
          style={framed ? [local.body, { transform: [{ scale }] }] : local.fill}
        >
          <View style={framed ? local.screen : local.fill}>
            <SafeAreaInsetsContext.Provider
              value={framed ? PHONE_INSETS : insets}
            >
              <FrameSizeContext.Provider value={framed ? SCREEN : null}>
                <OverlayHostContext.Provider value={framed ? host : null}>
                  {children}
                </OverlayHostContext.Provider>
              </FrameSizeContext.Provider>
            </SafeAreaInsetsContext.Provider>
            <View
              ref={(node) => setHost(node as unknown as HTMLElement | null)}
              style={local.overlay}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  fill: {
    flex: 1,
  },
  outside: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frameOutside,
  },
  // 화면을 두른 검은 몸체. 가장자리 빛과 그림자는 폭에 들지 않는 그림자로 그린다
  body: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -BODY_WIDTH / 2,
    marginTop: -BODY_HEIGHT / 2,
    width: BODY_WIDTH,
    height: BODY_HEIGHT,
    padding: PHONE_BEZEL,
    borderRadius: SCREEN_RADIUS + PHONE_BEZEL,
    backgroundColor: colors.phoneBody,
    boxShadow:
      '0 0 0 1px rgba(255, 255, 255, 0.16), 0 30px 90px rgba(0, 0, 0, 0.6)',
  },
  screen: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: SCREEN_RADIUS,
    backgroundColor: colors.background,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    pointerEvents: 'box-none',
  },
});
