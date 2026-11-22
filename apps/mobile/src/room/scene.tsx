// 내 방 세로 장면. 배경(놓인 물건 포함)은 한 장으로 그리고 지금 병·사람·펫·창밖 반짝임만 그 위에 얹어 움직인다.
// 펫을 누르면 말풍선으로 한마디 하며 반응하고, 그동안 모은 별이 병에 떨어지면 반짝 눈으로 보다가 말한다.
// 이름을 묻는 펫은 반짝 눈으로 서서 누를 때까지 말풍선을 띄운다
import {
  JAR_CAPACITY,
  PET_KINDS,
  SHELF_FULL_JARS,
  ROOM_CORE_W,
  ROOM_MIN_H,
  avatarPerson,
  miniJar,
  pet,
  petTopLeft,
  roomBackground,
  roomLayout,
  spark,
  starJar,
  heart,
  twinkle,
  type Avatar,
  type Grid,
  type JarFall,
  type PetKind,
  type PlacedItem,
  type RoomStyle,
  type Point,
  type RoomLayout,
} from '@starlit-days/pixel-art';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { BUBBLE_MS, DOZE_LINES, TAP_LINES, pickOne } from '../pet/lines';
import { SpeechBubble, TAIL_INSET, TAIL_OUT } from '../pet/speech-bubble';
import { tapHaptic } from '../ui/haptics';
import { PixelArt, fitCell } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';
import type { PetCue, PetCueKind } from './star-drop';

// 넓은 웹 화면에서도 방이 휴대폰 화면처럼 보이게 둔 폭(dp)
export const MAX_SCENE_WIDTH = 480;
export const MAX_CELL = 4;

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
export const PERSON_W = 24;
// 펫: 숨 쉬고 사람과 따로 깜빡인다
const PET_BREATH = [
  [1100, false],
  [900, true],
] as const;
const PET_BLINK = [
  [4300, false],
  [150, true],
] as const;
// 펫은 한 자리에 7초 머물다 다른 자리로 2칸씩 콩콩 뛰어간다
const PET_REST = 7000;
const PET_STEP = 2;
const PET_STEP_MS = 130;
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
// 펫을 누르면 하는 동작. 무작위로 고르되 바로 앞 동작은 고르지 않는다
export const REACTIONS = ['hop', 'heart', 'cheer', 'doze'] as const;
export type ReactionKind = (typeof REACTIONS)[number];
// 동작마다 마디의 길이(ms). 마지막 마디가 끝나면 반응이 끝나고, 펫은 그 자리에서 다시 14초 쉰다
export const TIMELINES: Record<ReactionKind, readonly number[]> = {
  // 위·아래·위로 두 번 폴짝 뛰고 말이 끝날 때까지 웃는다
  hop: [175, 175, 175, BUBBLE_MS - 525],
  // 웃는 얼굴로 머리 위에 하트를 띄운다
  heart: [BUBBLE_MS],
  // 두 번 폴짝 뛰고 사람도 같이 콩콩 뛴다
  cheer: [175, 175, 175, BUBBLE_MS - 525],
  // 졸다가(zzz) 깜짝 뛰어올라 깨고 말한다
  doze: [1400, 200, BUBBLE_MS],
};
// 동작 줄이기를 켰거나 펫이 별·빈 병·이름 답을 말하면 그 얼굴로 말만 한다
export const STILL = [BUBBLE_MS];
// 반짝 눈일 때 머리 위 노란 반짝이 둘은 거의 켜져 있다가 하나씩 잠깐 꺼진다(밝은 바닥에서도 눈에 띄게)
const SPARKLE_BLINK = [
  [450, 'both'],
  [150, 'right'],
  [450, 'both'],
  [150, 'left'],
] as const;
const SPARK = spark(3);
// 말풍선이 화면 가장자리와 띄우는 거리(dp)와 가장 넓은 폭(dp)
const BUBBLE_MARGIN = 8;
const BUBBLE_MAX_W = 240;
// 창밖 별은 1.5초마다 하나씩 차례로 반짝인다. 도트 그림처럼 밝기를 0.5 → 1 → 0.5로 끊어 바꿔서
// 반짝임 한 번에 화면을 네 번만 다시 그린다(투명도를 매 프레임 바꾸면 Android에서 큰 배경 위 합성이 버벅였다)
export const TWINKLE_GAP = 1500;
const TWINKLE_STEP = 120;
const TWINKLE = twinkle();
export const HEART = heart();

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
  // 화면 읽기 프로그램이 읽을 방 설명
  label: string;
  avatar: Avatar | null;
  // 병에 쌓인 별 수(끝낸 할 일 수). 받기 전이면 null이고 병을 그리지 않는다
  stars: number | null;
  // 다음 별이 떨어지는 자리. 떨어지는 별이 없으면 null이다
  fall: JarFall | null;
  // 병이 막 가득 차서 가득 찬 병을 잠깐 보이는 중인지(그동안 선반의 작은 병은 늘지 않는다)
  fullJar: boolean;
  // 별을 떨어뜨리는 중인지. 그동안 펫은 반짝 눈으로 보고 사람은 웃는다
  dropping: boolean;
  // 말풍선에 보일 펫 이름
  name: string;
  // 펫이 할 말(별이 다 떨어진 뒤, 빈 병 안내, 이름에 답한 뒤). 말하기 시작하면 onCueShown을 부른다
  cue: PetCue | null;
  onCueShown: (id: number) => void;
  // 펫이 이름을 묻는 말. 다른 말이나 별 떨어지기가 끝나면 누를 때까지 띄우고, 말풍선이나 펫을 누르면 onAsk를 부른다
  ask: string | null;
  onAsk: () => void;
  // 방의 칸에 놓인 키울 물건. 배경과 함께 그린다
  items: readonly PlacedItem[];
  // 꾸민 방. 꾸미기 창에서 고르는 동안은 고른 것을 바로 보인다
  style: RoomStyle;
  // 사람·펫 움직임과 창밖 반짝임. 동작 줄이기를 켰거나 화면이 가려졌으면 끈다
  animate: boolean;
  // 펫을 누를 수 있는지. 꾸미기 상태에서는 칸 누르기와 섞이지 않게 끈다
  petActive: boolean;
};

type Place = (p: Point) => ViewStyle;

// 선반에 그릴 가득 찬 병 수와 「+N」 표에 담을 수. 선반 자리보다 많으면 가장 바깥 자리를 「+N」 표가 쓴다
export function shelfJars(full: number): { shown: number; more: number } {
  return full > SHELF_FULL_JARS
    ? { shown: SHELF_FULL_JARS - 1, more: full - (SHELF_FULL_JARS - 1) }
    : { shown: full, more: 0 };
}

const MINI = miniJar();

// 선반의 가장 바깥 병 자리에 다 못 놓은 가득 찬 병 수를 「+N」으로 보인다(수는 방 설명이 화면 읽기 프로그램에 읽힌다)
export function ShelfMore({
  more,
  layout,
  at,
  cell,
}: {
  more: number;
  layout: RoomLayout;
  at: Place;
  cell: number;
}) {
  if (!more) return null;
  return (
    <View
      testID="shelf-more"
      aria-hidden
      pointerEvents="none"
      style={[
        at(layout.fullJars[SHELF_FULL_JARS - 1]),
        local.more,
        { width: MINI[0].length * cell, height: MINI.length * cell },
      ]}
    >
      <View style={local.moreTag}>
        <Text style={local.moreText}>{`+${more}`}</Text>
      </View>
    </View>
  );
}

export function RoomScene({
  cell,
  layout,
  left,
  label,
  avatar,
  stars,
  fall,
  fullJar,
  dropping,
  name,
  cue,
  onCueShown,
  ask,
  onAsk,
  items,
  style,
  animate,
  petActive,
}: Props) {
  const full =
    stars === null ? 0 : Math.floor(stars / JAR_CAPACITY) - (fullJar ? 1 : 0);
  const shelf = shelfJars(full);
  const background = useMemo(
    () => roomBackground(layout, shelf.shown, items, style),
    [layout, shelf.shown, items, style],
  );
  const jar = useMemo(
    () =>
      stars === null
        ? null
        : fullJar
          ? starJar(JAR_CAPACITY)
          : starJar(stars % JAR_CAPACITY, fall ?? undefined),
    [stars, fall, fullJar],
  );
  const at: Place = ({ x, y }) => ({
    position: 'absolute',
    left: left + x * cell,
    top: y * cell,
  });
  return (
    <View style={local.scene}>
      {/* Android는 배경을 텍스처로 한 번 그려 두고, 위의 작은 그림이 바뀔 때 배경의 칸들을 다시 그리지 않는다 */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        style={at({ x: 0, y: 0 })}
        renderToHardwareTextureAndroid
      >
        <PixelArt grid={background} cell={cell} />
      </View>
      <ShelfMore more={shelf.more} layout={layout} at={at} cell={cell} />
      {jar && (
        <View testID="room-jar" style={at(layout.jar)}>
          <PixelArt grid={jar} cell={cell} />
        </View>
      )}
      {animate &&
        layout.twinkles.map((p, n) => (
          <Twinkle
            key={`${p.x}-${p.y}`}
            testID="room-twinkle"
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
          left={left}
          animate={animate}
          petActive={petActive}
          dropping={dropping}
          name={name}
          cue={cue}
          onCueShown={onCueShown}
          ask={ask}
          onAsk={onAsk}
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
export function Frames({
  frames,
  shown,
  cell,
  style,
  testID,
}: {
  frames: readonly Grid[];
  shown: number;
  cell: number;
  style?: ViewStyle;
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

// 사람이 웃으며 위·아래·위·아래 콩콩 뛰는 마디(0이면 아님)와 그것을 시작하는 함수
export function useCheer() {
  const [cheer, setCheer] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function start() {
    clearTimeout(timer.current);
    const hop = (part: number) => {
      setCheer(part > CHEER.length ? 0 : part);
      if (part <= CHEER.length)
        timer.current = setTimeout(() => hop(part + 1), CHEER[part - 1]);
    };
    hop(1);
  }
  return [cheer, start] as const;
}

// 펫이 한 자리에 쉬다가 다른 자리로 걸어가고, 닿으면 onArrive를 부른다. paused 동안은 쉬고, 풀리면 다시 14초 쉰다.
// spot은 지금 쉬는(또는 떠난) 자리, step은 걸어온 걸음 수(0이면 쉬는 중)
function useWalk(
  animate: boolean,
  steps: number,
  paused: boolean,
  onArrive: () => void,
) {
  const [walk, setWalk] = useState({ spot: 0, step: 0 });
  const arrive = useEffectEvent(onArrive);
  useEffect(() => {
    if (!animate || paused) return;
    let step = 0;
    let timer = setTimeout(function next() {
      step = step < steps ? step + 1 : 0;
      // 갱신 함수는 나중에 돌 수 있어서 지금 걸음 수를 잡아 둔다
      const now = step;
      setWalk(({ spot }) =>
        now === 0 ? { spot: 1 - spot, step: now } : { spot, step: now },
      );
      if (step === 0) arrive();
      timer = setTimeout(next, step === 0 ? PET_REST : PET_STEP_MS);
    }, PET_REST);
    return () => clearTimeout(timer);
  }, [animate, steps, paused]);
  return walk;
}

// 펫을 누른 반응이나 펫이 하는 말(cue). still이면 동작 줄이기라 움직이지 않는다
type Reaction = {
  id: number;
  kind: ReactionKind | PetCueKind;
  line: string;
  still: boolean;
};

// 펫이 하는 말(cue)인지. 동작 없이 말만 한다
const isCue = (kind: Reaction['kind']): kind is PetCueKind =>
  !(REACTIONS as readonly string[]).includes(kind);

// 반응의 마디(1부터)에서 펫 장 번호와 말풍선이 보이는지
export function reactionFrame(
  { kind, still }: Pick<Reaction, 'kind' | 'still'>,
  part: number,
): { pose: number; talking: boolean } {
  // 별이 떨어진 뒤 하는 말은 반짝 눈으로 한다
  if (kind === 'stars' || kind === 'full')
    return { pose: POSE.sparkle, talking: true };
  if (still || isCue(kind)) return { pose: POSE.happy, talking: true };
  if (kind === 'doze')
    return {
      pose: part === 1 ? POSE.doze : part === 2 ? POSE.lift : POSE.happy,
      talking: part > 1,
    };
  if (kind === 'heart') return { pose: POSE.happy, talking: true };
  return {
    pose: part === 1 || part === 3 ? POSE.happyLift : POSE.happy,
    talking: true,
  };
}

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

function Residents({
  avatar,
  layout,
  at,
  cell,
  left,
  animate,
  petActive,
  dropping,
  name,
  cue,
  onCueShown,
  ask,
  onAsk,
}: {
  avatar: Avatar;
  layout: RoomLayout;
  at: Place;
  cell: number;
  left: number;
  animate: boolean;
  petActive: boolean;
  dropping: boolean;
  name: string;
  cue: PetCue | null;
  onCueShown: (id: number) => void;
  ask: string | null;
  onAsk: () => void;
}) {
  const petFrames = useMemo(() => petPoses(avatar.pet), [avatar.pet]);
  // 펫 그림은 자세가 달라도 크기가 같아서 첫 장으로 자리를 잡는다
  const petW = petFrames[0][0].length,
    petH = petFrames[0].length;
  const spots = layout.petSpots.map((spot) => petTopLeft(spot, petFrames[0]));
  const distance = Math.abs(spots[1].x - spots[0].x);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [part, setPart] = useState({ id: 0, part: 1 });
  const [cheer, startCheer] = useCheer();
  // 이름을 묻는 말풍선은 다른 말과 별 떨어지기가 끝난 뒤 띄운다. 꾸미기 상태에서는 숨긴다
  const asking = ask !== null && reaction === null && !dropping && petActive;
  // 별이 떨어지거나 말하거나 이름을 묻는 동안은 걷지 않는다
  const { spot, step } = useWalk(
    animate,
    Math.ceil(distance / PET_STEP),
    reaction !== null || dropping || asking,
    startCheer,
  );
  // 바로 앞 반응의 동작·말과 반응 번호
  const last = useRef<{
    kind: ReactionKind | null;
    line: string | null;
    id: number;
  }>({ kind: null, line: null, id: 0 });
  // 말풍선을 잰 크기. 반응마다, 묻는 말마다 다시 잰다
  const [bubbleSize, setBubbleSize] = useState({ id: 0, w: 0, h: 0 });
  const [askSize, setAskSize] = useState({ text: '', w: 0, h: 0 });
  // 말하기 시작한 cue. 말을 시작하면 부모에 알려 cue를 거둔다(탭을 바꿔 다시 그려도 다시 말하지 않는다)
  const [cueSeen, setCueSeen] = useState(0);
  if (cue && cue.id !== cueSeen) {
    setCueSeen(cue.id);
    // 누른 반응과 번호가 겹치지 않게 음수로 둔다
    setReaction({
      id: -cue.id,
      kind: cue.kind,
      line: cue.line,
      still: !animate,
    });
  }
  useEffect(() => {
    if (cue) onCueShown(cue.id);
  }, [cue, onCueShown]);

  // 반응의 마디를 넘기고, 마지막 마디가 끝나면 반응을 끝낸다
  useEffect(() => {
    if (!reaction) return;
    const marks =
      reaction.still || isCue(reaction.kind) ? STILL : TIMELINES[reaction.kind];
    let elapsed = 0;
    const timers = marks.map((ms, n) => {
      elapsed += ms;
      return setTimeout(
        () =>
          n + 1 < marks.length
            ? setPart({ id: reaction.id, part: n + 2 })
            : setReaction(null),
        elapsed,
      );
    });
    return () => timers.forEach(clearTimeout);
  }, [reaction]);

  // 쉬는 펫만 반응한다(걷는 중이나 반응하는 중, 별이 떨어지는 중에 누른 것은 무시한다). 이름을 묻는 중이면 이름 창을 연다
  function react() {
    if (asking) {
      onAsk();
      return;
    }
    if (reaction || step > 0 || dropping) return;
    const still = !animate;
    const kind = pickOne(REACTIONS, last.current.kind);
    const line = pickOne(
      kind === 'doze' && !still ? DOZE_LINES : TAP_LINES,
      last.current.line,
    );
    const id = last.current.id + 1;
    last.current = { kind, line, id };
    if (kind === 'cheer' && !still) startCheer();
    setReaction({ id, kind, line, still });
  }

  const from = spots[spot],
    to = spots[1 - spot];
  const petX =
    from.x + Math.sign(to.x - from.x) * Math.min(step * PET_STEP, distance);
  // 펫이 사람의 어느 쪽에 있는지(-1 왼쪽, 1 오른쪽)
  const petSide = Math.sign(petX + petW / 2 - (layout.person.x + PERSON_W / 2));
  const frame = reaction
    ? reactionFrame(reaction, part.id === reaction.id ? part.part : 1)
    : null;
  const pose = frame?.pose ?? (dropping || asking ? POSE.sparkle : undefined);
  // 펫 몸(윤곽선 포함)의 가운데(칸). 그림 오른쪽 끝 한 열은 z를 띄우는 자리라 몸이 없다
  const petMid = petX + (petW - 1) / 2;
  const showHeart = reaction?.kind === 'heart';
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
        happy={cheer > 0 || dropping}
        petSide={petSide}
        watching={step > 0 || reaction !== null || asking}
      />
      <Pet
        frames={petFrames}
        style={at({ x: petX, y: from.y })}
        cell={cell}
        animate={animate}
        step={step}
        pose={pose}
      />
      {pose === POSE.sparkle && (
        <Sparkles
          spots={PET_KINDS[avatar.pet].sparkles}
          at={(x, y) => at({ x: petX + x, y: from.y + y })}
          cell={cell}
          animate={animate}
        />
      )}
      {petActive && (
        // 펫 그림 위에 투명한 버튼을 얹는다
        <Pressable
          testID="room-pet-button"
          accessibilityRole="button"
          accessibilityLabel={asking ? `${name} 이름 짓기` : `${name} 쓰다듬기`}
          onPress={() => {
            tapHaptic();
            react();
          }}
          hitSlop={8}
          style={[
            at({ x: petX, y: from.y }),
            { width: petW * cell, height: petH * cell },
          ]}
        />
      )}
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
      {showHeart && (
        // 펫 머리 위(z를 띄우는 자리 위)에 하트가 뜬다
        <View
          testID="pet-heart"
          style={at({ x: Math.round(petMid - 3.5), y: from.y - 5 })}
        >
          <PixelArt grid={HEART} cell={cell} />
        </View>
      )}
      {reaction && frame?.talking && (
        <PetBubble
          key={reaction.id}
          name={name}
          text={reaction.line}
          cell={cell}
          left={left}
          sceneW={layout.w * cell + 2 * left}
          // 펫에서 사람 반대쪽으로 펼친다
          side={petSide}
          // 꼬리 끝이 펫(하트가 뜨면 하트) 위 한 칸에 온다
          anchorY={(from.y + (showHeart ? -6 : 1)) * cell}
          pointX={left + petMid * cell}
          size={bubbleSize.id === reaction.id ? bubbleSize : null}
          onSize={(w, h) => setBubbleSize({ id: reaction.id, w, h })}
        />
      )}
      {asking && (
        <PetBubble
          key={ask}
          name={name}
          text={ask}
          cell={cell}
          left={left}
          sceneW={layout.w * cell + 2 * left}
          side={petSide}
          anchorY={(from.y + 1) * cell}
          pointX={left + petMid * cell}
          size={askSize.text === ask ? askSize : null}
          onSize={(w, h) => setAskSize({ text: ask, w, h })}
          onPress={onAsk}
        />
      )}
    </>
  );
}

// 펫 위의 말풍선. 사람을 가리지 않게 펫에서 사람 반대쪽(side)으로 펼치고, 꼬리는 펫 쪽 끝에서 펫을 가리킨다.
// 처음에는 숨긴 채 크기를 재고, 잰 뒤 꼬리 끝이 (pointX, anchorY)에 오게 놓는다. 폭이 모자라면 말이 두 줄이 된다
export function PetBubble({
  name,
  text,
  cell,
  left,
  sceneW,
  side,
  anchorY,
  pointX,
  size,
  onSize,
  onPress,
  testID,
}: {
  name: string;
  text: string;
  cell: number;
  left: number;
  sceneW: number;
  // 펼치는 쪽(-1 왼쪽, 그 밖에는 오른쪽)
  side: number;
  anchorY: number;
  pointX: number;
  size: { w: number; h: number } | null;
  onSize: (w: number, h: number) => void;
  // 이름을 묻는 말풍선이면 누를 수 있다
  onPress?: () => void;
  testID?: string;
}) {
  const inset = TAIL_INSET * cell;
  // 펫 쪽 끝에서 펼치는 쪽 화면 가장자리까지가 쓸 수 있는 폭이다
  const room =
    side < 0
      ? pointX + inset - BUBBLE_MARGIN
      : sceneW - BUBBLE_MARGIN - (pointX - inset);
  const maxWidth = Math.min(BUBBLE_MAX_W, room);
  // 말풍선은 누르기를 아래 펫으로 넘기고, 이름을 묻는 말풍선만 누를 수 있다
  const bubble: ViewStyle = onPress
    ? { ...local.bubble, pointerEvents: 'auto' }
    : local.bubble;
  let style: ViewStyle = { ...bubble, maxWidth, opacity: 0 };
  let tailAt = 0;
  if (size) {
    const free = side < 0 ? pointX + inset - size.w : pointX - inset;
    // 테두리가 방 그림의 칸 줄에 맞게 왼쪽 끝을 칸 단위로 맞춘다
    const x = left + Math.round((free - left) / cell) * cell;
    style = {
      ...bubble,
      maxWidth,
      left: x,
      top: PixelRatio.roundToNearestPixel(anchorY - TAIL_OUT * cell - size.h),
    };
    tailAt = Math.min(Math.max(pointX - x, inset), size.w - inset);
  }
  return (
    <SpeechBubble
      name={name}
      text={text}
      unit={cell}
      tail="down"
      tailAt={tailAt}
      style={style}
      onLayout={({ nativeEvent: { layout } }) =>
        onSize(layout.width, layout.height)
      }
      onPress={onPress}
      accessibilityHint={onPress && '이름 짓기 창을 열어요'}
      actionLabel={onPress && '변경하기'}
      testID={testID}
    />
  );
}

// 사람: 0~5는 [가운데, 왼쪽, 오른쪽으로 돌린 고개] × [뜬 눈, 감은 눈], 6은 웃는 얼굴.
// 펫이 걷거나 반응하면 펫 쪽으로 고개를 돌려 보고, 쉬는 펫은 가끔 흘깃 본다. happy면(콩콩 뛰거나 별이 떨어질 때) 웃는다.
// petSide는 바라볼 쪽(-1 왼쪽, 1 오른쪽)이고, watching이면 늘 그쪽을 본다
export function Person({
  avatar,
  style,
  cell,
  animate,
  happy,
  petSide,
  watching,
  testID = 'room-person',
}: {
  avatar: Avatar;
  style: ViewStyle;
  cell: number;
  animate: boolean;
  happy: boolean;
  petSide: number;
  watching: boolean;
  testID?: string;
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
  const side = watching || glance ? petSide : 0;
  const shown =
    happy || smile ? 6 : (side < 0 ? 2 : side > 0 ? 4 : 0) + (blink ? 1 : 0);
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
function Sparkles({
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

// 창밖 별 위에 네 갈래 반짝임을 잠깐 켰다 끈다. first(ms) 뒤 처음 반짝이고 period(ms)마다 다시 반짝인다
export function Twinkle({
  testID,
  style,
  cell,
  first,
  period,
}: {
  testID: string;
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
    <View testID={testID} style={[style, { opacity }]}>
      <PixelArt grid={TWINKLE} cell={cell} />
    </View>
  );
}

const local = StyleSheet.create({
  // 「+N」 표는 병 자리 아래(선반 위)에 붙인다
  more: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  moreTag: {
    paddingHorizontal: 3,
    borderRadius: 4,
    backgroundColor: colors.cream,
  },
  moreText: {
    fontFamily: fonts.pixelSmall,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ink,
  },
  scene: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  stacked: { position: 'absolute', left: 0, top: 0 },
  hidden: { opacity: 0 },
  bubble: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
});
