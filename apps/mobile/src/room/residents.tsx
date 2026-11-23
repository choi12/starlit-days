// 내 방의 사람과 펫. 펫은 두 자리를 오가며 쉬고(useWalk), 누르면 말풍선으로 한마디 하며 반응하고, 별이 떨어지는 동안은 반짝 눈으로 본다.
// 이름을 묻는 펫은 누를 때까지 말풍선을 띄운다
import {
  PET_KINDS,
  petTopLeft,
  type Avatar,
  type RoomLayout,
} from '@starlit-days/pixel-art';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { DOZE_LINES, TAP_LINES, pickOne } from '../pet/lines';
import { tapHaptic } from '../ui/haptics';
import { PixelArt } from '../ui/pixel-art';
import type { Place } from './frames';
import { HEART, PERSON_W, Person, useCheer } from './person';
import { PetBubble } from './pet-bubble';
import {
  REACTIONS,
  STILL,
  TIMELINES,
  isCue,
  reactionFrame,
  type Reaction,
  type ReactionKind,
} from './pet-reactions';
import { POSE, Pet, Sparkles, petPoses } from './pet-sprite';
import type { PetCue } from './star-drop';

// 펫은 한 자리에 7초 머물다 다른 자리로 2칸씩 콩콩 뛰어간다
const PET_REST = 7000;
const PET_STEP = 2;
const PET_STEP_MS = 130;

// 펫이 한 자리에 쉬다가 다른 자리로 걸어가고, 닿으면 onArrive를 부른다. paused 동안(움직임을 멈춘 동안도)은 그 자리에 서 있고,
// 풀리면 쉬던 중이면 다시 7초 쉬고 걷던 중이면 남은 걸음을 이어 간다.
// spot은 지금 쉬는(또는 떠난) 자리, step은 걸어온 걸음 수(0이면 쉬는 중)
export function useWalk(
  animate: boolean,
  steps: number,
  paused: boolean,
  onArrive: () => void,
) {
  const [walk, setWalk] = useState({ spot: 0, step: 0 });
  // 멈췄다 풀려도 걷던 걸음부터 잇게 걸음 수를 효과 밖에 둔다(처음부터 걸으면 떠난 자리 근처로 순간 이동했다)
  const walked = useRef(0);
  const arrive = useEffectEvent(onArrive);
  useEffect(() => {
    if (!animate || paused) return;
    let timer = setTimeout(
      function next() {
        const step = walked.current < steps ? walked.current + 1 : 0;
        walked.current = step;
        setWalk(({ spot }) =>
          step === 0 ? { spot: 1 - spot, step } : { spot, step },
        );
        if (step === 0) arrive();
        timer = setTimeout(next, step === 0 ? PET_REST : PET_STEP_MS);
      },
      walked.current === 0 ? PET_REST : PET_STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [animate, steps, paused]);
  return walk;
}

export function Residents({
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
