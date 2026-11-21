// 화면 안에서 고르는 둥근 탭 줄. 고른 탭 뒤의 노란 표시가 그 자리로 미끄러지고, 기기에서 동작 줄이기를 켰으면 바로 옮긴다.
// 꾸미기 화면(몸·머리·상의·하의·신발·펫)과 친구 화면(친구·신청·찾기)이 같이 쓴다
import { newsDot } from '@starlit-days/pixel-art';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useFrameDimensions } from './frame';
import { PixelArt } from './pixel-art';
import { colors, fonts } from './styles';
import { Text } from './text';

const PADDING = 4;
const DOT = newsDot();

export type SegmentedTab<K extends string> = {
  key: K;
  label: string;
  // true면 이름 오른쪽 위 모서리에 새 소식과 같은 빨간 점을 걸친다
  dot?: boolean;
  // 화면 읽기 프로그램이 읽는 이름. 없으면 label이다
  accessibilityLabel?: string;
};

type Props<K extends string> = {
  tabs: readonly SegmentedTab<K>[];
  selected: K;
  onSelect: (key: K) => void;
};

export function SegmentedTabs<K extends string>({
  tabs,
  selected,
  onSelect,
}: Props<K>) {
  const window = useFrameDimensions();
  // 처음에는 화면 폭에서 좌우 여백을 빼 어림하고, 그린 뒤 실제 폭으로 고친다
  const [width, setWidth] = useState(window.width - 48);
  const tabWidth = (width - 2 * PADDING) / tabs.length;
  const index = Math.max(
    0,
    tabs.findIndex(({ key }) => key === selected),
  );
  // 노란 표시의 자리. 값은 탭 순번이다
  const [indicator] = useState(() => new Animated.Value(index));
  const shown = useRef(index);

  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (reduce) => {
        if (reduce) {
          indicator.setValue(index);
          return;
        }
        Animated.timing(indicator, {
          toValue: index,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          // 200ms 이동이라 JS로 충분하다
          useNativeDriver: false,
        }).start();
      },
      () => indicator.setValue(index),
    );
  }, [index, indicator]);

  return (
    <View
      style={local.tabs}
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <Animated.View
        style={[
          local.indicator,
          {
            width: tabWidth,
            transform: [
              {
                translateX: indicator.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, tabWidth],
                }),
              },
            ],
          },
        ]}
      />
      {tabs.map(({ key, label, dot, accessibilityLabel }) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityLabel={accessibilityLabel}
          aria-selected={selected === key}
          onPress={() => onSelect(key)}
          style={local.tab}
        >
          <View>
            <Text style={[local.text, selected === key && local.textSelected]}>
              {label}
            </Text>
            {dot && (
              <View style={local.dot}>
                <PixelArt grid={DOT} cell={2} />
              </View>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const local = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    padding: PADDING,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  indicator: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: 999,
    backgroundColor: colors.accent,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '700',
    color: colors.muted,
  },
  textSelected: {
    color: colors.onAccent,
  },
  // 「방명록」 버튼·「이웃」 탭 아이콘의 점처럼 글자 오른쪽 위 모서리에 걸친다
  dot: {
    position: 'absolute',
    top: -4,
    right: -10,
  },
});
