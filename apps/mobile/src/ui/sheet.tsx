// 화면 아래에 붙어 뜨는 창. 바깥을 누르거나, 「닫기」나 기기의 뒤로 가기로 닫고, 위쪽(손잡이·제목)을 아래로 끌어내려도 닫는다.
// 입력 칸이 있으면 키보드 위로 올라간다
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nativeDriver } from './motion';
import { Overlay } from './overlay';
import { colors, fonts, styles } from './styles';
import { Text } from './text';

// 이만큼(dp) 끌어내리거나 빠르게 내려 던지면 닫는다
const CLOSE_DRAG = 80;
const CLOSE_SPEED = 1;

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  // 스크롤 밖 「닫기」 바로 위에 늘 보이게 둘 것(꾸미기 창의 구매하기 등)
  footer?: ReactNode;
  // 창 높이를 화면의 90%로 정하고 children을 스크롤 없이 놓는다. children 가운데 하나가 flex로 남는 높이를 받는다(꾸미기 창의 미리보기)
  fill?: boolean;
};

export function Sheet({
  visible,
  title,
  onClose,
  children,
  footer,
  fill,
}: Props) {
  const insets = useSafeAreaInsets();
  // 끌어내린 거리. 다시 열 때 제자리로 돌린다
  const [drag] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (visible) drag.setValue(0);
  }, [visible, drag]);
  // 끌어내려 닫은 차례. 늘면 onClose를 부른다
  const [dragged, setDragged] = useState(0);
  const closeByDrag = useEffectEvent(onClose);
  useEffect(() => {
    if (dragged > 0) closeByDrag();
  }, [dragged]);
  const [pan] = useState(() => {
    const back = () =>
      Animated.spring(drag, {
        toValue: 0,
        useNativeDriver: nativeDriver,
      }).start();
    return PanResponder.create({
      // 손잡이·제목 자리에는 누를 것이 없어 닿자마자 받는다(움직일 때만 받으면 Android에서는 다른 뷰가 먼저 가져가 끌기가 오지 않았다)
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_event, { dx, dy }) =>
        dy > 4 && Math.abs(dy) > Math.abs(dx),
      onPanResponderMove: (_event, { dy }) => drag.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_event, { dy, vy }) => {
        if (dy > CLOSE_DRAG || vy > CLOSE_SPEED) setDragged((n) => n + 1);
        else back();
      },
      onPanResponderTerminate: back,
    });
  });

  return (
    <Overlay visible={visible} onRequestClose={onClose}>
      {/* 키보드가 창을 가리지 않게 키보드만큼 아래를 띄운다. Android도 앱이 화면 끝까지 그려서 창이 저절로 줄지 않는다 */}
      <KeyboardAvoidingView behavior="padding" style={local.root}>
        {/* 바깥 어두운 곳. 화면 읽기 프로그램은 아래 「닫기」 버튼을 쓴다 */}
        <Pressable
          testID="sheet-backdrop"
          accessible={false}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, local.backdrop]}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            local.panel,
            fill && local.fill,
            {
              paddingBottom: insets.bottom + 16,
              transform: [{ translateY: drag }],
            },
          ]}
        >
          {/* 일반 앱의 아래 창처럼 위 가운데에 손잡이 막대를 두고, 손잡이와 제목 자리를 끌어내려 닫는다 */}
          <View testID="sheet-grab" style={local.grab} {...pan.panHandlers}>
            <View style={local.handle} aria-hidden />
            <Text style={local.title} accessibilityRole="header">
              {title}
            </Text>
          </View>
          {fill ? (
            <View style={local.filled}>{children}</View>
          ) : (
            // 키보드가 떠 있어도 버튼을 한 번에 누른다(기본값은 첫 누르기로 키보드만 내린다)
            <ScrollView
              style={local.list}
              contentContainerStyle={local.items}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          )}
          {footer}
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.quietButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quietButtonText}>닫기</Text>
          </Pressable>
        </Animated.View>
      </KeyboardAvoidingView>
    </Overlay>
  );
}

const local = StyleSheet.create({
  // 위 여백까지 끌 수 있게 판의 위 여백을 이 자리가 갖는다
  grab: {
    gap: 16,
    marginTop: -20,
    paddingTop: 20,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginTop: -6,
    marginBottom: -4,
    borderRadius: 3,
    backgroundColor: colors.tabOff,
  },
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  backdrop: {
    backgroundColor: 'rgba(8, 6, 40, 0.6)',
  },
  // 넓은 웹 화면에서도 휴대폰 화면 폭으로 둔다
  panel: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '80%',
    gap: 16,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.background,
  },
  fill: {
    height: '90%',
    maxHeight: '90%',
  },
  filled: {
    flex: 1,
    gap: 8,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.text,
  },
  list: {
    flexGrow: 0,
  },
  items: {
    gap: 8,
  },
});
