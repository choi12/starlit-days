// 밤하늘에 흩뿌린 별점과 반짝이. 놓인 칸을 덮고 그 안의 비율 자리에 그린다(장식이라 화면 읽기에서 뺀다)
import { spark } from '@starlit-days/pixel-art';
import { type ReactNode, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  PixelRatio,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { nativeDriver, useReduceMotion } from './motion';
import { PixelArt } from './pixel-art';

// [가로 %, 세로 %, 모양]. 별이 칸 밖 글자에 닿지 않게 세로는 70% 안쪽에 둔다
export type Star = readonly [x: number, y: number, kind: 'dot' | 'spark'];

const SPARK = spark(5);
// 사이트 하늘 별(twinkle)처럼 4초에 한 번 0.25까지 흐려졌다 돌아온다
const HALF_CYCLE = 2000;

type Props = {
  stars: readonly Star[];
  // 칸 하나의 크기(dp). 별점은 한 칸, 반짝이는 5칸이다
  cell: number;
  // 별마다 박자를 어긋나게 반짝인다. 기기에서 동작 줄이기를 켰으면 멈춘다
  twinkle?: boolean;
};

export function NightSky({ stars, cell, twinkle = false }: Props) {
  const size = PixelRatio.roundToNearestPixel(cell);
  const reduce = useReduceMotion();
  return (
    <View style={local.sky} aria-hidden>
      {stars.map(([x, y, kind], n) => (
        <Twinkle
          key={`${x}-${y}`}
          animate={twinkle && !reduce}
          // 별마다 시작을 늦춰 한꺼번에 깜빡이지 않게 한다
          delay={(n * 1300) % (HALF_CYCLE * 2)}
          style={[local.star, { left: `${x}%`, top: `${y}%` }]}
        >
          {kind === 'spark' ? (
            <PixelArt grid={SPARK} cell={size} />
          ) : (
            <View style={[local.dot, { width: size, height: size }]} />
          )}
        </Twinkle>
      ))}
    </View>
  );
}

function Twinkle({
  animate,
  delay,
  style,
  children,
}: {
  animate: boolean;
  delay: number;
  style: ViewStyle[];
  children: ReactNode;
}) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!animate) {
      opacity.setValue(1);
      return;
    }
    const half = {
      duration: HALF_CYCLE,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: nativeDriver,
    };
    const animation = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.25, ...half }),
          Animated.timing(opacity, { toValue: 1, ...half }),
        ]),
      ),
    ]);
    animation.start();
    return () => animation.stop();
  }, [animate, delay, opacity]);
  return (
    <Animated.View style={[...style, { opacity }]}>{children}</Animated.View>
  );
}

const local = StyleSheet.create({
  sky: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  star: { position: 'absolute' },
  // 사이트 이웃 그림의 하늘 별(흰 한 칸)
  dot: { backgroundColor: '#ffffff' },
});
