// 방 장면의 펫 그림. 자세별 그림 장(POSE 순서), 숨쉬기·깜빡임·걷기 장을 고르는 Pet, 반짝 눈일 때 머리 위 반짝이
import { pet, spark, type Grid, type PetKind } from '@starlit-days/pixel-art';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { Frames, useCycle } from './frames';

// 펫: 숨 쉬고 사람과 따로 깜빡인다
const PET_BREATH = [
  [1100, false],
  [900, true],
] as const;
const PET_BLINK = [
  [4300, false],
  [150, true],
] as const;
// 펫 장 번호(petFrames의 순서)
export const POSE = {
  open: 0,
  blink: 1,
  out: 2,
  outBlink: 3,
  lift: 4,
  happy: 5,
  happyLift: 6,
  doze: 7,
  sparkle: 8,
} as const;
// 반짝 눈일 때 머리 위 노란 반짝이 둘은 거의 켜져 있다가 하나씩 잠깐 꺼진다(밝은 바닥에서도 눈에 띄게)
const SPARKLE_BLINK = [
  [450, 'both'],
  [150, 'right'],
  [450, 'both'],
  [150, 'left'],
] as const;
const SPARK = spark(3);

// 펫 그림 장들. 순서는 POSE다
export function petPoses(kind: PetKind): Grid[] {
  return [
    pet(kind),
    pet(kind, { eyes: 'blink' }),
    pet(kind, { squash: true }),
    pet(kind, { squash: true, eyes: 'blink' }),
    pet(kind, { lift: 1 }),
    // 웃을 때도 입은 펫마다 원래 입이다(벌린 입보다 귀엽다)
    pet(kind, { eyes: 'happy' }),
    pet(kind, { eyes: 'happy', lift: 1 }),
    pet(kind, { eyes: 'blink', zzz: true }),
    pet(kind, { eyes: 'sparkle' }),
  ];
}

// 펫: 쉴 때는 [뜬 눈, 감은 눈] × [들이쉼, 눌린 숨], 걸을 때는 뛰어오른 장과 내려선 장을 번갈아 보인다.
// 반응하는 동안은 pose 장을 보인다
export function Pet({
  frames,
  style,
  cell,
  animate,
  step,
  pose,
  testID = 'room-pet',
}: {
  frames: readonly Grid[];
  style: ViewStyle;
  cell: number;
  animate: boolean;
  step: number;
  pose?: number;
  testID?: string;
}) {
  const out = useCycle(animate, PET_BREATH, 1400);
  const blink = useCycle(animate, PET_BLINK, 6400);
  const shown =
    pose ??
    (step > 0
      ? step % 2
        ? POSE.lift
        : POSE.open
      : (out ? POSE.out : POSE.open) + (blink ? 1 : 0));
  return (
    <Frames
      frames={frames}
      shown={shown}
      cell={cell}
      style={style}
      testID={testID}
    />
  );
}

// 반짝 눈인 펫의 머리 위 노란 반짝이 둘. spots는 펫 그림 왼쪽 위에서 잰 반짝이의 왼쪽 위다
export function Sparkles({
  spots,
  at,
  cell,
  animate,
}: {
  spots: readonly (readonly [number, number])[];
  at: (x: number, y: number) => ViewStyle;
  cell: number;
  animate: boolean;
}) {
  const lit = useCycle(animate, SPARKLE_BLINK);
  return spots.map(([x, y], n) => (
    <View
      key={n}
      testID="pet-sparkle"
      style={[
        at(x, y),
        lit !== 'both' && (lit === 'left') !== (n === 0) && local.hidden,
      ]}
    >
      <PixelArt grid={SPARK} cell={cell} />
    </View>
  ));
}

const local = StyleSheet.create({
  hidden: { opacity: 0 },
});
