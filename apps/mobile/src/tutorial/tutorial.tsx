// 처음 가입한 회원에게 탭을 차례로 옮겨 다니며 보여 주는 안내(보유 별과 별빛 유리병 → 꾸미기 → 할 일 → 이웃 창문 → 친구 → 할 일 더하기).
// 탭 화면 위에 어둡게 깔고, 가리키는 요소(tutorial-targets)를 재서 그 바로 아래나 위에 말풍선을 두고 꼬리를 그 가운데로 보낸다.
// 요소는 탭 레이아웃의 틀(frame, 요소와 이 덮개의 공통 조상)을 기준으로 잰다. iOS·Android(Fabric)의 measureLayout은 기준이 조상이어야 해서
// 형제인 덮개를 기준으로 하면 실패한다. 덮개는 틀을 가득 채우므로 틀 기준 자리가 곧 덮개 안 자리다.
// 안내하는 동안 탭 화면(children)은 화면 읽기 프로그램에서 감추고, 단계마다 그 단계를 읽어 준다.
// 끝내거나 건너뛰면 기기에 회원마다 남겨 다시 띄우지 않는다
import AsyncStorage from '@react-native-async-storage/async-storage';
import { miniJar, spark, type Grid } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import {
  Fragment,
  type ReactNode,
  type RefObject,
  useEffect,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useAuth } from '../auth/auth-context';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { TAIL_H, TipBubble } from '../ui/tip-bubble';
import {
  type TargetNode,
  type TutorialTargetName,
  useTutorialTargets,
} from './tutorial-targets';

const key = (userId: number) => `tutorial-done:${userId}`;

// 말풍선 폭과 화면 가장자리 여백
const W = 284;
const EDGE = 12;

type Step = {
  route: '/' | '/todos' | '/neighbors' | '/friends';
  target: TutorialTargetName;
  // 가리키는 요소의 이름
  title: string;
  // **로 감싼 말은 굵게 보이고, [별]·[병]은 상태 알약과 같은 별·유리병 그림으로 보인다
  text: string;
};

export const TUTORIAL: readonly Step[] = [
  {
    route: '/',
    target: 'stats',
    title: '보유 별과 별빛 유리병',
    text: '[별]은 **보유 별**, [병]은 **별빛 유리병**에 모인 별이에요. **할 일을 그날 끝낼 때마다** 둘 다 하나씩 늘고, **아이템을 사면 보유 별만 줄어요.**',
  },
  {
    route: '/',
    target: 'decorate',
    title: '꾸미기',
    text: '할 일로 **키운 물건**을 방에 놓고, 모은 별로 **벽지·바닥·러그·커튼**을 사서 방을 바꿀 수 있어요.',
  },
  {
    route: '/todos',
    target: 'todos-tab',
    title: '할 일',
    text: '할 일을 **그날 체크**하면 펫이 응원하고 **별을 하나** 받아요. **매일 하는 일**은 방의 물건도 키워 줘요.',
  },
  {
    route: '/neighbors',
    target: 'windows',
    title: '이웃 창문',
    text: '**불 켜진 창문**은 오늘 할 일을 하나라도 끝낸 이웃이에요. **창문을 누르면** 이웃 방에 놀러 가서 응원하거나 방명록을 남길 수 있어요.',
  },
  {
    route: '/friends',
    target: 'friends-tab',
    title: '친구',
    text: '**「찾기」에서 핸들로** 친구를 찾거나 이웃 방에서 **친구 신청**을 보낼 수 있어요. 친구 방명록에는 **비밀글**도 남길 수 있어요.',
  },
  {
    route: '/todos',
    target: 'add',
    title: '할 일 더하기',
    text: '**＋ 버튼으로 오늘 할 일을 더하고** 끝내 보세요. 내 방 유리병에 별이 하나 떨어져요!',
  },
];

// 글 속 그림. 상태 알약과 같은 별·유리병이고, 화면 읽기 프로그램에는 그 이름으로 읽힌다.
// 유리병은 글자 높이(약 16)에 맞게 조금 작게 그려 줄 높이를 늘리지 않는다
const ICONS: Record<string, { grid: Grid; cell: number; name: string }> = {
  '[별]': { grid: spark(5), cell: 3, name: '별' },
  '[병]': { grid: miniJar(), cell: 1.5, name: '유리병' },
};
const ICON_TOKEN = /(\[별\]|\[병\])/;
// 본문 글자 크기(local.text). 글 속 그림은 바닥이 글자의 기준선에 놓이는데 한글의 가운데는 기준선에서
// 글자 크기의 약 0.36배 위라(프리텐다드 14px로 웹에서 잰 값 5px) 그림이 위로 떠 보인다. 그만큼 내려 가운데를 맞춘다
const TEXT_SIZE = 14;

function InlineIcon({ grid, cell }: { grid: Grid; cell: number }) {
  const height = grid.length * PixelRatio.roundToNearestPixel(cell);
  const drop = PixelRatio.roundToNearestPixel(height / 2 - TEXT_SIZE * 0.36);
  return (
    <View style={{ transform: [{ translateY: drop }] }}>
      <PixelArt grid={grid} cell={cell} />
    </View>
  );
}

function withIcons(part: string) {
  return part
    .split(ICON_TOKEN)
    .map((piece, n) =>
      n % 2 ? (
        <InlineIcon key={n} grid={ICONS[piece].grid} cell={ICONS[piece].cell} />
      ) : (
        piece
      ),
    );
}

// 화면 읽기 프로그램이 읽을 글(굵게 표시를 빼고 그림을 이름으로 바꾼다)
function spoken(text: string): string {
  return text
    .replaceAll('**', '')
    .split(ICON_TOKEN)
    .map((piece, n) => (n % 2 ? ICONS[piece].name : piece))
    .join('');
}

type Rect = { x: number; y: number; w: number; h: number };

type Props = {
  // 탭 화면과 이 덮개를 함께 담은 틀
  frame: RefObject<TargetNode | null>;
  // 덮개 아래의 탭 화면
  children: ReactNode;
};

export function TutorialOverlay({ frame, children }: Props) {
  const { me } = useAuth();
  const userId = me?.id ?? null;
  const { get } = useTutorialTargets();
  const [step, setStep] = useState<number | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // 잰 요소 자리. 단계가 바뀌면 그 단계를 다시 잴 때까지 쓰지 않는다
  const [measured, setMeasured] = useState<{ step: number; rect: Rect } | null>(
    null,
  );
  // 끝내 재지 못한 단계. 그때만 말풍선을 화면 가운데쯤에 둔다
  const [unmeasured, setUnmeasured] = useState<number | null>(null);

  // 안내를 본 적 없는 회원이면 첫 단계부터 띄운다. 기기 저장소를 읽지 못하면 띄우지 않는다(사이트 데이터를 막은 브라우저 등)
  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    AsyncStorage.getItem(key(userId))
      .then((done) => {
        if (cancelled || done) return;
        setStep(0);
        router.navigate(TUTORIAL[0].route);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // 단계마다 가리킬 요소를 잰다. 화면을 옮긴 뒤 요소가 그려질 때까지 몇 번 다시 잰다
  useEffect(() => {
    if (step === null) return;
    let tries = 0;
    let found = false;
    let timer: ReturnType<typeof setTimeout>;
    const measure = () => {
      const node = get(TUTORIAL[step].target);
      if (node && frame.current) {
        node.measureLayout(frame.current, (x, y, w, h) => {
          found = true;
          setMeasured({ step, rect: { x, y, w, h } });
        });
      }
      if (++tries < 8) timer = setTimeout(measure, 250);
      else if (!found) setUnmeasured(step);
    };
    timer = setTimeout(measure, 150);
    return () => clearTimeout(timer);
  }, [step, get, frame]);

  // iOS는 aria-live가 없어 단계마다 직접 읽어 준다(Android·웹은 말풍선의 aria-live가 읽는다)
  useEffect(() => {
    if (step !== null && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(
        `${TUTORIAL[step].title}. ${spoken(TUTORIAL[step].text)}`,
      );
  }, [step]);

  function finish() {
    setStep(null);
    AsyncStorage.setItem(key(userId!), '1').catch(() => {});
  }

  function next() {
    if (step === TUTORIAL.length - 1) {
      finish();
      return;
    }
    const to = step! + 1;
    setStep(to);
    if (TUTORIAL[to].route !== TUTORIAL[step!].route)
      router.navigate(TUTORIAL[to].route);
  }

  // 덮개를 띄우거나 거둘 때 탭 화면을 다시 마운트하지 않게 탭 화면을 늘 같은 자리에 둔다
  const open = step !== null && userId !== null;
  return (
    <>
      {/* 덮개는 손가락은 막지만 화면 읽기 프로그램의 초점은 막지 못해 안내하는 동안 탭 화면을 감춘다 */}
      <View style={local.content} aria-hidden={open}>
        {children}
      </View>
      {open && (
        <Backdrop
          step={step}
          rect={measured?.step === step ? measured.rect : null}
          unmeasured={unmeasured === step}
          size={size}
          onSize={setSize}
          onNext={next}
          onFinish={finish}
        />
      )}
    </>
  );
}

// 어두운 덮개와 그 단계의 말풍선
function Backdrop({
  step,
  rect,
  unmeasured,
  size,
  onSize,
  onNext,
  onFinish,
}: {
  step: number;
  // 잰 요소 자리. 재기 전이면 null
  rect: Rect | null;
  // 끝내 재지 못해 말풍선을 화면 가운데쯤에 둔다
  unmeasured: boolean;
  size: { w: number; h: number } | null;
  onSize: (size: { w: number; h: number }) => void;
  onNext: () => void;
  onFinish: () => void;
}) {
  const now = TUTORIAL[step];
  const last = step === TUTORIAL.length - 1;
  // 재는 동안에는 말풍선을 숨겨, 다른 자리에 잠깐 보였다가 옮겨 가지 않게 한다
  const waiting = !rect && !unmeasured;

  // 요소가 화면 위쪽 절반이면 그 아래에(꼬리 위로), 아래쪽이면 그 위에(꼬리 아래로) 둔다
  let place: object = { top: '30%', alignSelf: 'center' };
  let tail: 'up' | 'down' = 'up';
  let tailX = W / 2;
  if (rect && size) {
    const center = rect.x + rect.w / 2;
    const left = Math.min(Math.max(EDGE, center - W / 2), size.w - W - EDGE);
    tailX = center - left;
    if (rect.y + rect.h / 2 < size.h / 2) {
      place = { left, top: rect.y + rect.h + TAIL_H + 4 };
    } else {
      tail = 'down';
      place = { left, bottom: size.h - rect.y + TAIL_H + 4 };
    }
  }

  return (
    <View
      style={local.backdrop}
      testID="tutorial"
      aria-modal
      onLayout={({ nativeEvent: { layout } }) =>
        onSize({ w: layout.width, h: layout.height })
      }
    >
      <View
        style={[local.bubble, place, waiting && local.waiting]}
        aria-live="polite"
      >
        <TipBubble tail={tail} tailX={tailX}>
          <Text style={local.count}>{`${step + 1} / ${TUTORIAL.length}`}</Text>
          <Text style={local.title} accessibilityRole="header">
            {now.title}
          </Text>
          <Text style={local.text} accessibilityLabel={spoken(now.text)}>
            {now.text.split('**').map((part, n) => (
              <Fragment key={n}>
                {n % 2 ? (
                  <Text style={local.bold}>{withIcons(part)}</Text>
                ) : (
                  withIcons(part)
                )}
              </Fragment>
            ))}
          </Text>
          <View style={local.buttons}>
            {!last && (
              <Pressable
                accessibilityRole="button"
                onPress={onFinish}
                style={local.skip}
              >
                <Text style={local.skipText}>건너뛰기</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={onNext}
              style={({ pressed }) => [
                styles.smallButton,
                local.next,
                pressed && styles.smallPressed,
              ]}
            >
              <Text style={[styles.smallButtonText, local.nextText]}>
                {last ? '시작하기' : '다음'}
              </Text>
            </Pressable>
          </View>
        </TipBubble>
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  content: {
    flex: 1,
  },
  // 탭 화면과 탭 판 위를 어둡게 덮어 안내하는 동안 다른 곳을 누르지 않게 한다
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5, 4, 20, 0.5)',
  },
  bubble: {
    position: 'absolute',
    width: W,
  },
  waiting: {
    opacity: 0,
  },
  count: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkMuted,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  bold: {
    fontWeight: '700',
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  skip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  skipText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkMuted,
  },
  next: {
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentShadow,
  },
  nextText: {
    color: colors.onAccent,
  },
});
