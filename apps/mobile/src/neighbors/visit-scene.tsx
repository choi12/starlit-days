// 이웃 방 세로 장면. 주인이 꾸민 방(병·놓인 물건)은 배경 한 장으로 그리고, 문 쪽에 손님(내 사람·펫), 그 오른쪽에 주인 사람·펫을 얹는다.
// 두 사람은 서로 마주 보고 펫은 걷지 않고 제자리에서 숨쉰다. 들어오면 둘이 웃으며 말풍선으로 인사하고(주인 「어서 와!」, 이어서 손님 「안녕!」),
// 펫을 누르면 말없이 동작만 한다. 응원하면 두 사람과 두 펫 머리 위에 하트가 뜨고 모두 웃는다
import {
  DEFAULT_ROOM_STYLE,
  JAR_CAPACITY,
  petTopLeft,
  roomBackground,
  starJar,
  type Avatar,
  type PlacedItem,
  type Point,
  type RoomLayout,
  type RoomStyle,
} from '@starlit-days/pixel-art';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { BUBBLE_MS, pickOne } from '../pet/lines';
import { HEART, PERSON_W, Person, useCheer } from '../room/person';
import { PetBubble } from '../room/pet-bubble';
import {
  REACTIONS,
  STILL,
  TIMELINES,
  reactionFrame,
  type ReactionKind,
} from '../room/pet-reactions';
import { POSE, Pet, petPoses } from '../room/pet-sprite';
import type { SceneFit } from '../room/scene';
import { ShelfMore, shelfJars } from '../room/shelf';
import { TWINKLE_GAP, Twinkle } from '../room/twinkle';
import { PixelArt } from '../ui/pixel-art';

// 방을 받기 전에는 물건 없이 그린다. 그릴 때마다 배경을 다시 만들지 않게 같은 배열을 쓴다
const NO_ITEMS: PlacedItem[] = [];

// 방 주인의 모습과 방에 보일 것
export type VisitOwner = {
  avatar: Avatar;
  stars: number;
  items: readonly PlacedItem[];
  style: RoomStyle;
};

type Props = SceneFit & {
  // 화면 읽기 프로그램이 읽을 방 설명
  label: string;
  // 받기 전이면 null이고 빈 방만 그린다
  owner: VisitOwner | null;
  // 손님(나)의 모습
  guest: Avatar | null;
  // 응원한 차례 번호. 늘면 두 사람과 두 펫이 하트를 띄우고 웃는다
  cheer: number;
  // 인사 말풍선의 이름표(방 주인·손님 닉네임)
  names: { owner: string; guest: string };
  // 사람·펫 움직임과 창밖 반짝임. 동작 줄이기를 켰거나 화면이 가려졌으면 끈다
  animate: boolean;
};

type Place = (p: Point) => ViewStyle;

export function VisitScene({
  cell,
  layout,
  left,
  label,
  owner,
  guest,
  cheer,
  names,
  animate,
}: Props) {
  // 방과 내 모습을 받으면 한 번 인사한다(화면에 돌아와도 다시 하지 않는다)
  const ready = owner !== null && guest !== null;
  const greeting = useGreeting(ready);
  const stars = owner?.stars ?? null;
  const items = owner?.items ?? NO_ITEMS;
  const style = owner?.style ?? DEFAULT_ROOM_STYLE;
  const shelf = shelfJars(
    stars === null ? 0 : Math.floor(stars / JAR_CAPACITY),
  );
  const background = useMemo(
    () => roomBackground(layout, shelf.shown, items, style),
    [layout, shelf.shown, items, style],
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
        <View testID="visit-jar" style={at(layout.jar)}>
          <PixelArt grid={jar} cell={cell} />
        </View>
      )}
      {animate &&
        layout.twinkles.map((p, n) => (
          <Twinkle
            key={`${p.x}-${p.y}`}
            testID="visit-twinkle"
            // 반짝임(3×3)의 가운데가 별 자리에 온다
            style={at({ x: p.x - 1, y: p.y - 1 })}
            cell={cell}
            first={500 + n * TWINKLE_GAP}
            period={layout.twinkles.length * TWINKLE_GAP}
          />
        ))}
      {owner && guest && (
        // 동작 줄이기를 바꾸거나 화면에 돌아오면 첫 장면부터 다시 움직인다
        <Visitors
          key={String(animate)}
          owner={owner.avatar}
          guest={guest}
          layout={layout}
          at={at}
          cell={cell}
          left={left}
          animate={animate}
          cheer={cheer}
          greeting={greeting}
          names={names}
        />
      )}
    </View>
  );
}

// 들어와서 하는 인사의 차례. 주인이 먼저 말하고 손님이 답한다(ms는 시작 시각과 말풍선이 떠 있는 시간)
const GREETING = [
  { who: 'owner', text: '어서 와!', at: 400, ms: 1700 },
  { who: 'guest', text: '안녕!', at: 2100, ms: 1700 },
] as const;
type Greeting = (typeof GREETING)[number] | null;

// 지금 말하는 인사. 인사하는 동안(첫 말부터 마지막 말이 끝날 때까지) 두 사람이 웃는다
function useGreeting(ready: boolean): { line: Greeting; on: boolean } {
  const [step, setStep] = useState(-1);
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const timers = GREETING.flatMap((g, n) => [
      setTimeout(() => setStep(n), g.at),
      setTimeout(
        () => setStep((now) => (now === n ? GREETING.length : now)),
        g.at + g.ms,
      ),
    ]);
    return () => timers.forEach(clearTimeout);
  }, [ready]);
  return {
    line: step >= 0 && step < GREETING.length ? GREETING[step] : null,
    on: step >= 0 && step < GREETING.length,
  };
}

// 누른 펫이 말없이 하는 동작(폴짝·하트·같이 콩콩·졸다 깨기). 바로 앞 동작은 고르지 않고, 하는 동안 다시 누른 것은 무시한다.
// 동작 줄이기면 웃는 얼굴만 잠깐 보인다. 같이 콩콩이면 onCheer로 사람을 뛰게 한다
function usePetTap(animate: boolean, onCheer: () => void) {
  const [tap, setTap] = useState<{
    id: number;
    kind: ReactionKind;
    still: boolean;
  } | null>(null);
  const [part, setPart] = useState({ id: 0, part: 1 });
  const last = useRef<{ kind: ReactionKind | null; id: number }>({
    kind: null,
    id: 0,
  });
  // 동작의 마디를 넘기고, 마지막 마디가 끝나면 동작을 끝낸다
  useEffect(() => {
    if (!tap) return;
    const marks = tap.still ? STILL : TIMELINES[tap.kind];
    let elapsed = 0;
    const timers = marks.map((ms, n) => {
      elapsed += ms;
      return setTimeout(
        () =>
          n + 1 < marks.length
            ? setPart({ id: tap.id, part: n + 2 })
            : setTap(null),
        elapsed,
      );
    });
    return () => timers.forEach(clearTimeout);
  }, [tap]);
  function press() {
    if (tap) return;
    const kind = pickOne(REACTIONS, last.current.kind);
    const id = last.current.id + 1;
    last.current = { kind, id };
    const still = !animate;
    if (kind === 'cheer' && !still) onCheer();
    setTap({ id, kind, still });
  }
  const pose = tap
    ? reactionFrame(tap, part.id === tap.id ? part.part : 1).pose
    : undefined;
  return { pose, heart: tap?.kind === 'heart', press };
}

function Visitors({
  owner,
  guest,
  layout,
  at,
  cell,
  left,
  animate,
  cheer,
  greeting,
  names,
}: {
  owner: Avatar;
  guest: Avatar;
  layout: RoomLayout;
  at: Place;
  cell: number;
  left: number;
  animate: boolean;
  cheer: number;
  greeting: { line: Greeting; on: boolean };
  names: { owner: string; guest: string };
}) {
  const { visit } = layout;
  const guestFrames = useMemo(() => petPoses(guest.pet), [guest.pet]);
  const ownerFrames = useMemo(() => petPoses(owner.pet), [owner.pet]);
  const [guestHop, startGuestHop] = useCheer();
  const [ownerHop, startOwnerHop] = useCheer();
  const guestTap = usePetTap(animate, startGuestHop);
  const ownerTap = usePetTap(animate, startOwnerHop);
  // 응원하면 말 하나가 떠 있는 동안 두 사람과 두 펫이 하트를 띄운다. 처음 그릴 때의 번호는 이미 지난 응원이다
  const [cheerSeen, setCheerSeen] = useState(cheer);
  const [cheering, setCheering] = useState(false);
  if (cheer !== cheerSeen) {
    setCheerSeen(cheer);
    setCheering(true);
  }
  useEffect(() => {
    if (!cheering) return;
    const timer = setTimeout(() => setCheering(false), BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [cheering]);

  const pets = [
    {
      who: 'guest',
      frames: guestFrames,
      spot: petTopLeft(visit.guestPet, guestFrames[0]),
      pose: cheering ? POSE.happy : guestTap.pose,
      heart: cheering || guestTap.heart,
      press: guestTap.press,
      label: '내 펫 쓰다듬기',
    },
    {
      who: 'owner',
      frames: ownerFrames,
      spot: petTopLeft(visit.ownerPet, ownerFrames[0]),
      pose: cheering ? POSE.happy : ownerTap.pose,
      heart: cheering || ownerTap.heart,
      press: ownerTap.press,
      label: '이웃 펫 쓰다듬기',
    },
  ] as const;
  const people = [
    // 손님은 오른쪽의 주인을, 주인은 왼쪽의 손님을 본다
    { who: 'guest', avatar: guest, at: visit.guest, hop: guestHop, side: 1 },
    { who: 'owner', avatar: owner, at: visit.owner, hop: ownerHop, side: -1 },
  ] as const;
  const speaker =
    greeting.line && people.find((p) => p.who === greeting.line?.who);
  return (
    <>
      {people.map(({ who, avatar, at: p, hop, side }) => (
        <Fragment key={who}>
          <Person
            avatar={avatar}
            // 콩콩 뛸 때는 한 칸 위로
            style={at({ x: p.x, y: p.y - (hop === 1 || hop === 3 ? 1 : 0) })}
            cell={cell}
            animate={animate}
            happy={hop > 0 || cheering || greeting.on}
            petSide={side}
            watching
            testID={`visit-${who}`}
          />
          {(hop > 0 || cheering) && (
            // 콩콩 뛰거나 응원받는 동안 머리 위 가운데에 하트(7칸)가 뜬다
            <View
              testID={`visit-${who}-heart`}
              style={at({ x: p.x + PERSON_W / 2 - 3, y: p.y - 9 })}
            >
              <PixelArt grid={HEART} cell={cell} />
            </View>
          )}
        </Fragment>
      ))}
      {pets.map(({ who, frames, spot, pose, heart, press, label }) => {
        const petW = frames[0][0].length,
          petH = frames[0].length;
        // 펫 몸(윤곽선 포함)의 가운데(칸). 그림 오른쪽 끝 한 열은 z를 띄우는 자리라 몸이 없다
        const petMid = spot.x + (petW - 1) / 2;
        return (
          <Fragment key={who}>
            <Pet
              frames={frames}
              style={at(spot)}
              cell={cell}
              animate={animate}
              step={0}
              pose={pose}
              testID={`visit-${who}-pet`}
            />
            {heart && (
              <View
                testID={`visit-${who}-pet-heart`}
                style={at({ x: Math.round(petMid - 3.5), y: spot.y - 5 })}
              >
                <PixelArt grid={HEART} cell={cell} />
              </View>
            )}
            {/* 펫 그림 위에 투명한 버튼을 얹는다 */}
            <Pressable
              testID={`visit-${who}-pet-button`}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={press}
              hitSlop={8}
              style={[at(spot), { width: petW * cell, height: petH * cell }]}
            />
          </Fragment>
        );
      })}
      {greeting.line && speaker && (
        <GreetingBubble
          key={greeting.line.who}
          testID="greeting-bubble"
          name={greeting.line.who === 'owner' ? names.owner : names.guest}
          text={greeting.line.text}
          cell={cell}
          left={left}
          sceneW={layout.w * cell + 2 * left}
          // 손님은 문 쪽(왼쪽)으로, 주인은 오른쪽으로 펼쳐 서로를 가리지 않는다
          side={speaker.side === 1 ? -1 : 1}
          anchorY={(speaker.at.y + 1) * cell}
          pointX={left + (speaker.at.x + PERSON_W / 2) * cell}
        />
      )}
    </>
  );
}

// 인사 말풍선. 크기를 잰 뒤 꼬리 끝이 말하는 사람 머리 위에 오게 놓는다
function GreetingBubble(
  props: Omit<Parameters<typeof PetBubble>[0], 'size' | 'onSize'>,
) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <PetBubble {...props} size={size} onSize={(w, h) => setSize({ w, h })} />
  );
}

const local = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
