// 내 방 세로 장면. 배경(놓인 물건 포함)은 한 장으로 그리고 지금 병·사람·펫·창밖 반짝임만 그 위에 얹어 움직인다
import {
  JAR_CAPACITY,
  ROOM_CORE_W,
  ROOM_MIN_H,
  avatarPerson,
  pet,
  petTopLeft,
  roomBackground,
  roomLayout,
  starJar,
  heart,
  twinkle,
  type Avatar,
  type Grid,
  type PlacedItem,
  type Point,
  type RoomLayout,
} from '@starlit-days/pixel-art';
import { useEffect, useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, View, type ViewStyle } from 'react-native';
import { PixelArt, fitCell } from '../ui/pixel-art';

// 넓은 웹 화면에서도 방이 휴대폰 화면처럼 보이게 둔 폭(dp)
export const MAX_SCENE_WIDTH = 480;
const MAX_CELL = 4;

// 사람은 숨쉬지 않는다(목·다리 줄을 빼는 숨쉬기는 묘기나 무릎 굽히기처럼 보였다).
// 3.6초마다 0.15초 깜빡이고, 9초마다 1.6초 웃고, 7초마다 1.2초 쉬는 펫을 흘깃 본다
const BLINK = [
  [3600, false],
  [150, true],
] as const;
const SMILE = [
  [7400, false],
  [1600, true],
] as const;
const GLANCE = [
  [5800, false],
  [1200, true],
] as const;
// 펫이 옆 자리에 오면 웃는 얼굴로 위·아래·위·아래 콩콩 뛰고, 그동안 머리 위에 하트가 뜬다(ms)
const CHEER = [175, 175, 175, 1075];
// 사람 그림 폭(칸)
const PERSON_W = 24;
// 펫: 숨 쉬고 사람과 따로 깜빡인다
const PET_BREATH = [
  [1100, false],
  [900, true],
] as const;
const PET_BLINK = [
  [4300, false],
  [150, true],
] as const;
// 펫은 한 자리에 14초 머물다 다른 자리로 2칸씩 콩콩 뛰어간다
const PET_REST = 14000;
const PET_STEP = 2;
const PET_STEP_MS = 130;
// 창밖 별은 1.5초마다 하나씩 차례로 반짝인다. 도트 그림처럼 밝기를 0.5 → 1 → 0.5로 끊어 바꿔서
// 반짝임 한 번에 화면을 네 번만 다시 그린다(투명도를 매 프레임 바꾸면 Android에서 큰 배경 위 합성이 버벅였다)
const TWINKLE_GAP = 1500;
const TWINKLE_STEP = 120;
const TWINKLE = twinkle();
const HEART = heart();

export type SceneFit = {
  // 칸 하나의 크기(dp, 기기 화소의 정수배)
  cell: number;
  layout: RoomLayout;
  // 배경을 가운데에 맞추려고 왼쪽으로 민 거리(dp, 0 이하)
  left: number;
};

// width×height(dp) 화면에서 위쪽 inset(dp)을 상태 표시가 덮을 때의 칸 크기와 배치.
// 폭에 가운데 120칸, 덮인 곳 아래 높이에 ROOM_MIN_H칸이 들어가는 칸 크기 중 작은 쪽이다(낮은 웹 창에서 바닥이 잘리지 않는다)
export function fitScene(
  width: number,
  height: number,
  inset: number,
): SceneFit {
  const cell = Math.min(
    fitCell(width, ROOM_CORE_W, MAX_CELL),
    fitCell(height - inset, ROOM_MIN_H, MAX_CELL),
  );
  const w = Math.ceil(width / cell);
  return {
    cell,
    layout: roomLayout(w, Math.ceil(height / cell), Math.ceil(inset / cell)),
    left: PixelRatio.roundToNearestPixel((width - w * cell) / 2),
  };
}

type Props = SceneFit & {
  avatar: Avatar | null;
  // 끝낸 할 일 수. 받기 전이면 null이고 병을 그리지 않는다
  stars: number | null;
  // 방의 칸에 놓인 키울 물건. 배경과 함께 그린다
  items: readonly PlacedItem[];
  // 사람·펫 움직임과 창밖 반짝임. 동작 줄이기를 켰거나 화면이 가려졌으면 끈다
  animate: boolean;
};

type Place = (p: Point) => ViewStyle;

export function RoomScene({
  cell,
  layout,
  left,
  avatar,
  stars,
  items,
  animate,
}: Props) {
  const full = stars === null ? 0 : Math.floor(stars / JAR_CAPACITY);
  const background = useMemo(
    () => roomBackground(layout, full, items),
    [layout, full, items],
  );
  const jar = useMemo(
    () => (stars === null ? null : starJar(stars % JAR_CAPACITY)),
    [stars],
  );
  const at: Place = ({ x, y }) => ({
    position: 'absolute',
    left: left + x * cell,
    top: y * cell,
  });
  return (
    <View style={local.scene}>
      {/* Android는 배경을 텍스처로 한 번 그려 두고, 위의 작은 그림이 바뀔 때 배경의 칸들을 다시 그리지 않는다 */}
      <View style={at({ x: 0, y: 0 })} renderToHardwareTextureAndroid>
        <PixelArt grid={background} cell={cell} />
      </View>
      {jar && (
        <View style={at(layout.jar)}>
          <PixelArt grid={jar} cell={cell} />
        </View>
      )}
      {animate &&
        layout.twinkles.map((p, n) => (
          <Twinkle
            key={`${p.x}-${p.y}`}
            // 반짝임(3×3)의 가운데가 별 자리에 온다
            style={at({ x: p.x - 1, y: p.y - 1 })}
            cell={cell}
            first={500 + n * TWINKLE_GAP}
            period={layout.twinkles.length * TWINKLE_GAP}
          />
        ))}
      {avatar && (
        // 동작 줄이기를 바꾸거나 화면에 돌아오면 첫 장면(펫은 처음 자리)부터 다시 움직인다
        <Residents
          key={String(animate)}
          avatar={avatar}
          layout={layout}
          at={at}
          cell={cell}
          animate={animate}
        />
      )}
    </View>
  );
}

// steps의 [머무는 시간(ms), 값]을 차례로 돌며 지금 값을 준다. 첫 값은 first(ms) 동안 머문다.
// animate가 false면 첫 값에 머문다
function useCycle<T>(
  animate: boolean,
  steps: readonly (readonly [number, T])[],
  first = steps[0][0],
): T {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!animate) return;
    let i = 0;
    let timer = setTimeout(function next() {
      i = (i + 1) % steps.length;
      setIndex(i);
      timer = setTimeout(next, steps[i][0]);
    }, first);
    return () => clearTimeout(timer);
  }, [animate, steps, first]);
  return steps[index][1];
}

// 같은 크기의 그림 여러 장을 겹쳐 두고 shown번째만 보인다. 장을 바꿀 때 그림을 다시 만들지 않는다
function Frames({
  frames,
  shown,
  cell,
  style,
  testID,
}: {
  frames: readonly Grid[];
  shown: number;
  cell: number;
  style: ViewStyle;
  testID: string;
}) {
  return (
    <View testID={testID} style={style}>
      {frames.map((grid, n) => (
        <View
          key={n}
          style={[n > 0 && local.stacked, n !== shown && local.hidden]}
        >
          <PixelArt grid={grid} cell={cell} />
        </View>
      ))}
    </View>
  );
}

// 펫이 한 자리에 쉬다가 다른 자리로 걸어가고, 닿으면 사람이 콩콩 뛴다.
// spot은 지금 쉬는(또는 떠난) 자리, step은 걸어온 걸음 수(0이면 쉬는 중), cheer는 콩콩의 몇째 마디(0이면 아님)
function useResidents(animate: boolean, steps: number) {
  const [walk, setWalk] = useState({ spot: 0, step: 0 });
  const [cheer, setCheer] = useState(0);
  useEffect(() => {
    if (!animate) return;
    let step = 0;
    let cheerTimer: ReturnType<typeof setTimeout> | undefined;
    const hop = (part: number) => {
      setCheer(part > CHEER.length ? 0 : part);
      if (part <= CHEER.length)
        cheerTimer = setTimeout(() => hop(part + 1), CHEER[part - 1]);
    };
    let timer = setTimeout(function next() {
      step = step < steps ? step + 1 : 0;
      // 갱신 함수는 나중에 돌 수 있어서 지금 걸음 수를 잡아 둔다
      const now = step;
      setWalk(({ spot }) =>
        now === 0 ? { spot: 1 - spot, step: now } : { spot, step: now },
      );
      if (step === 0) hop(1);
      timer = setTimeout(next, step === 0 ? PET_REST : PET_STEP_MS);
    }, PET_REST);
    return () => {
      clearTimeout(timer);
      clearTimeout(cheerTimer);
    };
  }, [animate, steps]);
  return { ...walk, cheer };
}

function Residents({
  avatar,
  layout,
  at,
  cell,
  animate,
}: {
  avatar: Avatar;
  layout: RoomLayout;
  at: Place;
  cell: number;
  animate: boolean;
}) {
  const petFrames = useMemo(() => {
    const kind = avatar.pet;
    return [
      pet(kind),
      pet(kind, { eyes: 'blink' }),
      pet(kind, { squash: true }),
      pet(kind, { squash: true, eyes: 'blink' }),
      pet(kind, { lift: 1 }),
    ];
  }, [avatar.pet]);
  // 펫 그림은 자세가 달라도 크기가 같아서 첫 장으로 자리를 잡는다
  const spots = layout.petSpots.map((spot) => petTopLeft(spot, petFrames[0]));
  const distance = Math.abs(spots[1].x - spots[0].x);
  const { spot, step, cheer } = useResidents(
    animate,
    Math.ceil(distance / PET_STEP),
  );
  const from = spots[spot],
    to = spots[1 - spot];
  const petX =
    from.x + Math.sign(to.x - from.x) * Math.min(step * PET_STEP, distance);
  // 펫이 사람의 어느 쪽에 있는지(-1 왼쪽, 1 오른쪽)
  const petSide = Math.sign(
    petX + petFrames[0][0].length / 2 - (layout.person.x + PERSON_W / 2),
  );
  return (
    <>
      <Person
        avatar={avatar}
        // 콩콩 뛸 때는 한 칸 위로
        style={at({
          x: layout.person.x,
          y: layout.person.y - (cheer === 1 || cheer === 3 ? 1 : 0),
        })}
        cell={cell}
        animate={animate}
        cheering={cheer > 0}
        petSide={petSide}
        petWalking={step > 0}
      />
      <Pet
        frames={petFrames}
        style={at({ x: petX, y: from.y })}
        cell={cell}
        animate={animate}
        step={step}
      />
      {cheer > 0 && (
        // 콩콩 뛰는 동안 머리 위 가운데에 하트(7칸)가 뜬다
        <View
          testID="room-heart"
          style={at({
            x: layout.person.x + PERSON_W / 2 - 3,
            y: layout.person.y - 9,
          })}
        >
          <PixelArt grid={HEART} cell={cell} />
        </View>
      )}
    </>
  );
}

// 사람: 0~5는 [가운데, 왼쪽, 오른쪽으로 돌린 고개] × [뜬 눈, 감은 눈], 6은 웃는 얼굴.
// 펫이 걸으면 펫 쪽으로 고개를 돌려 따라보고, 쉬는 펫은 가끔 흘깃 본다
function Person({
  avatar,
  style,
  cell,
  animate,
  cheering,
  petSide,
  petWalking,
}: {
  avatar: Avatar;
  style: ViewStyle;
  cell: number;
  animate: boolean;
  cheering: boolean;
  petSide: number;
  petWalking: boolean;
}) {
  const frames = useMemo(
    () => [
      ...([0, -1, 1] as const).flatMap((turn) => [
        avatarPerson(avatar, 'default', turn),
        avatarPerson(avatar, 'blink', turn),
      ]),
      avatarPerson(avatar, 'happy'),
    ],
    [avatar],
  );
  const blink = useCycle(animate, BLINK);
  const smile = useCycle(animate, SMILE);
  const glance = useCycle(animate, GLANCE);
  const side = petWalking || glance ? petSide : 0;
  const shown =
    cheering || smile ? 6 : (side < 0 ? 2 : side > 0 ? 4 : 0) + (blink ? 1 : 0);
  return (
    <Frames
      frames={frames}
      shown={shown}
      cell={cell}
      style={style}
      testID="room-person"
    />
  );
}

// 펫: 쉴 때는 [뜬 눈, 감은 눈] × [들이쉼, 눌린 숨], 걸을 때는 뛰어오른 장과 내려선 장을 번갈아 보인다
function Pet({
  frames,
  style,
  cell,
  animate,
  step,
}: {
  frames: readonly Grid[];
  style: ViewStyle;
  cell: number;
  animate: boolean;
  step: number;
}) {
  const out = useCycle(animate, PET_BREATH, 1400);
  const blink = useCycle(animate, PET_BLINK, 6400);
  const shown = step > 0 ? (step % 2 ? 4 : 0) : (out ? 2 : 0) + (blink ? 1 : 0);
  return (
    <Frames
      frames={frames}
      shown={shown}
      cell={cell}
      style={style}
      testID="room-pet"
    />
  );
}

// 창밖 별 위에 네 갈래 반짝임을 잠깐 켰다 끈다. first(ms) 뒤 처음 반짝이고 period(ms)마다 다시 반짝인다
function Twinkle({
  style,
  cell,
  first,
  period,
}: {
  style: ViewStyle;
  cell: number;
  first: number;
  period: number;
}) {
  const steps = useMemo(
    () =>
      [
        [period - 4 * TWINKLE_STEP, 0],
        [TWINKLE_STEP, 0.5],
        [2 * TWINKLE_STEP, 1],
        [TWINKLE_STEP, 0.5],
      ] as const,
    [period],
  );
  const opacity = useCycle(true, steps, first);
  return (
    <View testID="room-twinkle" style={[style, { opacity }]}>
      <PixelArt grid={TWINKLE} cell={cell} />
    </View>
  );
}

const local = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  stacked: { position: 'absolute', left: 0, top: 0 },
  hidden: { opacity: 0 },
});
