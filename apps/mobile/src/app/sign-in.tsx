// 로그인 화면. 불 켜진 이웃 건물 아래에서 구글 계정으로 로그인하고, 처음이면 가입 화면으로 넘어간다.
// 웹 체험판 빌드에서는 구글 없이 체험 계정으로 들어가는 「체험해 보기」를 둔다
import { logo, tower, towerWindow } from '@starlit-days/pixel-art';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  PixelRatio,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/auth-context';
import { googleSignInAvailable } from '../auth/google';
import { GoogleButton } from '../auth/google-button';
import { demoErrorMessage, errorMessage } from '../auth/messages';
import { DEMO_ENABLED } from '../config';
import { useFrameDimensions } from '../ui/frame';
import { nativeDriver, useReduceMotion } from '../ui/motion';
import { NightSky, type Star } from '../ui/night-sky';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const LOGO = logo();
// 사이트 이웃 그림의 건물(104칸). 둘레의 별과 초승달도 이 그림에 들어 있다
const TOWER = tower();
const TOWER_CELLS = TOWER[0].length;
// 천천히 켜졌다 꺼지는 꺼진 창문 둘 [층, 열]
const GLOWING = [towerWindow(1, 0), towerWindow(3, 3)];
const GLOW_FADE = 1200,
  GLOW_ON = 3000,
  GLOW_OFF = 2800,
  GLOW_STAGGER = 3500;

// 체험판 빌드에서 버튼 아래 안내(320dp에서 세 줄)와 그 위 간격이 차지하는 높이. 건물을 그만큼 줄인다
const DEMO_NOTICE_HEIGHT = 16 + 3 * 20;

// 로고 위, 로고와 건물 사이, 건물과 버튼 사이 빈 하늘의 별
const SKY_TOP: Star[] = [
  [6, 30, 'spark'],
  [24, 62, 'dot'],
  [48, 18, 'dot'],
  [72, 56, 'dot'],
  [88, 20, 'spark'],
];
const SKY_MIDDLE: Star[] = [
  [8, 50, 'dot'],
  [30, 16, 'dot'],
  [64, 40, 'dot'],
  [88, 12, 'spark'],
  [94, 62, 'dot'],
];
const SKY_BOTTOM: Star[] = [
  [6, 24, 'dot'],
  [36, 58, 'dot'],
  [70, 20, 'dot'],
  [90, 52, 'dot'],
];

export default function SignInScreen() {
  const { signIn, startDemo, notice } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { width, height } = useFrameDimensions();
  const insets = useSafeAreaInsets();
  // 로고는 칸 5까지 키운다
  const logoCell = Math.max(
    1,
    Math.min(5, Math.floor((width - 48) / LOGO[0].length)),
  );
  // 건물은 칸 3까지 키우고, 좁거나 낮은 화면에서는 로고·문구·버튼과 빈 하늘 자리를 남기고 줄인다
  const reserved =
    insets.top +
    insets.bottom +
    48 +
    LOGO.length * logoCell +
    36 +
    52 +
    48 +
    (DEMO_ENABLED ? DEMO_NOTICE_HEIGHT : 0);
  const cell = Math.max(
    1,
    Math.min(
      3,
      Math.floor((width - 48) / TOWER_CELLS),
      Math.floor((height - reserved) / TOWER_CELLS),
    ),
  );

  async function run(
    action: () => Promise<void>,
    message: typeof errorMessage,
  ) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View
      style={[
        styles.screen,
        local.screen,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 },
      ]}
    >
      <View style={local.skyTop}>
        <NightSky stars={SKY_TOP} cell={cell} twinkle />
      </View>
      <View style={local.brand}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel="Starlit Days"
        >
          <PixelArt grid={LOGO} cell={logoCell} />
        </View>
        <Text style={local.tagline}>오늘을 끝낸 방, 내 창문에 불이 켜져요</Text>
      </View>
      <View style={local.skyMiddle}>
        <NightSky stars={SKY_MIDDLE} cell={cell} twinkle />
      </View>
      <View style={local.tower} aria-hidden>
        <GlowingTower cell={cell} />
      </View>
      <View style={local.skyBottom}>
        <NightSky stars={SKY_BOTTOM} cell={cell} twinkle />
      </View>
      <View style={local.actions}>
        {googleSignInAvailable && (
          <GoogleButton
            onPress={() => void run(signIn, errorMessage)}
            disabled={busy}
          />
        )}
        {DEMO_ENABLED && (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void run(startDemo, demoErrorMessage)}
              style={({ pressed }) => [
                styles.button,
                local.demo,
                busy && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.buttonText}>체험해 보기</Text>
            </Pressable>
            <Text style={[styles.note, local.centered, local.demo]}>
              구글 로그인 없이 둘러보는 체험판이에요.
            </Text>
          </>
        )}
        {!googleSignInAvailable && !DEMO_ENABLED && (
          <Text style={[styles.note, local.centered]}>
            웹에서는 아직 로그인할 수 없어요. iOS·Android 앱에서 로그인해
            주세요.
          </Text>
        )}
        {notice && <Text style={[styles.note, local.centered]}>{notice}</Text>}
        {error && (
          <Text
            style={[styles.error, local.centered]}
            accessibilityRole="alert"
          >
            {error}
          </Text>
        )}
      </View>
    </View>
  );
}

// 건물 위에 불을 켠 창문 조각을 겹쳐 천천히 켰다 끈다. 기기에서 동작 줄이기를 켰으면 꺼진 채로 둔다
function GlowingTower({ cell }: { cell: number }) {
  const reduce = useReduceMotion();
  const size = PixelRatio.roundToNearestPixel(cell);
  return (
    <View>
      <PixelArt grid={TOWER} cell={size} />
      {!reduce &&
        GLOWING.map((glow, n) => (
          <WindowGlow
            key={`${glow.x}-${glow.y}`}
            {...glow}
            size={size}
            delay={n * GLOW_STAGGER}
          />
        ))}
    </View>
  );
}

function WindowGlow({
  x,
  y,
  grid,
  size,
  delay,
}: ReturnType<typeof towerWindow> & { size: number; delay: number }) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const fade = (toValue: number) =>
      Animated.timing(opacity, {
        toValue,
        duration: GLOW_FADE,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: nativeDriver,
      });
    const animation = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.sequence([
          fade(1),
          Animated.delay(GLOW_ON),
          fade(0),
          Animated.delay(GLOW_OFF),
        ]),
      ),
    ]);
    animation.start();
    return () => animation.stop();
  }, [delay, opacity]);
  return (
    <Animated.View
      style={[local.glow, { left: x * size, top: y * size, opacity }]}
    >
      <PixelArt grid={grid} cell={size} />
    </Animated.View>
  );
}

const local = StyleSheet.create({
  // 빈 하늘(flex)이 자리를 나누므로 줄 간격을 두지 않는다
  screen: { justifyContent: 'flex-start', gap: 0 },
  // 로고·문구와 건물을 한 덩어리로 위쪽에 두고, 건물과 버튼 사이를 더 넓게 둔다
  skyTop: { flex: 1 },
  skyMiddle: { flex: 0.6 },
  skyBottom: { flex: 1.4 },
  brand: { alignItems: 'center', gap: 12 },
  // 갈무리14는 15px용 도트 글꼴이다
  tagline: {
    fontFamily: fonts.pixel,
    fontSize: 15,
    lineHeight: 24,
    color: colors.muted,
    textAlign: 'center',
  },
  tower: { alignItems: 'center' },
  glow: { position: 'absolute' },
  actions: { gap: 16, alignItems: 'center' },
  centered: { textAlign: 'center' },
  // 좁은 화면에서는 구글 버튼처럼 넓게, 넓은 웹 화면에서는 가운데에 알맞은 폭으로
  demo: { width: '100%', maxWidth: 360 },
});
