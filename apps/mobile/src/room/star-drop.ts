// 「내 방」을 열 때 그동안 모은 별을 병에 하나씩 떨어뜨린다. 기기에 둔 마지막으로 본 별 수와 지금 별 수로 떨어뜨릴 별을 정하고,
// 떨어지는 장면(쌓인 별 수·떨어지는 별 자리·가득 찬 병)과 다 떨어진 뒤 펫이 할 말을 차례로 준다.
// 펫이 이름을 묻는 동안은 빈 병 안내를 미뤘다가, 이름에 답한 말이 끝난 뒤 한다
import { JAR_CAPACITY, starFall, type JarFall } from '@starlit-days/pixel-art';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  BUBBLE_MS,
  EMPTY_LINES,
  FULL_LINES,
  KEPT_LINES,
  NAMED_LINES,
  pickOne,
  starLines,
} from '../pet/lines';
import { tapHaptic } from '../ui/haptics';
import { loadSeenStars, saveSeenStars } from './seen-stars';

// 방을 연 뒤 첫 별이 떨어지기까지, 떨어지는 별 한 장, 별이 쌓인 뒤 다음 별까지, 가득 찬 병을 보이는 시간(ms)
export const DROP_START_MS = 700;
export const FALL_FRAME_MS = 50;
export const LAND_MS = 150;
export const FULL_JAR_MS = 900;

// from+1번째부터 to번째 별까지 떨어뜨린다
export type DropPlan = { from: number; to: number };

// seen은 마지막으로 본 별 수(없으면 null), stars는 지금 별 수다. 본 적이 없으면(새 회원, 다시 깐 앱) 지금 병에 든 별만,
// 새 별이 병 하나보다 많으면 마지막 병 하나만큼만 떨어뜨린다. 체크를 풀어 별이 줄었으면(seen > stars) 떨어뜨리지 않는다
export function planDrop(seen: number | null, stars: number): DropPlan | null {
  const from = Math.max(
    seen ?? stars - (stars % JAR_CAPACITY),
    stars - JAR_CAPACITY,
  );
  return from < stars ? { from, to: stars } : null;
}

// 떨어지는 장면 한 장. stars는 병에 쌓인 별 수(떨어지는 별은 빼고 센다)이고, fullJar면 막 가득 찬 병을 보이는 중이다
export type DropFrame = {
  stars: number;
  fall: JarFall | null;
  fullJar: boolean;
};

// 별이 떨어지고 쌓이는 데 쓰는 시간의 한도(ms). 넘으면 떨어지는 장·쌓이는 시간을 같은 비율로 줄인다(한 장은 FASTEST_FRAME_MS보다 짧지 않다).
// 며칠 만에 열어 새 별이 많아도 2~3초 안에 끝난다
export const DROP_BUDGET_MS = 2200;
export const FASTEST_FRAME_MS = 16;

// 별 하나가 떨어져 쌓이기까지 걸리는 보통 시간(ms)
const starMs = (n: number) =>
  starFall(n % JAR_CAPACITY).length * FALL_FRAME_MS + LAND_MS;

// 떨어지는 장면의 장들. [앞 장에서 이 장으로 넘어가기까지 기다리는 시간(ms), 장]. 마지막 장 뒤 LAND_MS가 지나면 끝난다
export function dropFrames({ from, to }: DropPlan): [number, DropFrame][] {
  const frames: [number, DropFrame][] = [];
  let total = 0;
  for (let n = from; n < to; n++) total += starMs(n);
  const scale = Math.min(1, DROP_BUDGET_MS / total);
  const fallMs = Math.max(FASTEST_FRAME_MS, Math.round(FALL_FRAME_MS * scale));
  const landMs = Math.max(FASTEST_FRAME_MS, Math.round(LAND_MS * scale));
  let wait = DROP_START_MS;
  for (let n = from; n < to; n++) {
    for (const fall of starFall(n % JAR_CAPACITY)) {
      frames.push([wait, { stars: n, fall, fullJar: false }]);
      wait = fallMs;
    }
    const full = (n + 1) % JAR_CAPACITY === 0;
    frames.push([wait, { stars: n + 1, fall: null, fullJar: full }]);
    wait = landMs;
    // 가득 찬 병을 잠깐 보인 뒤 선반의 작은 병으로 옮기고 빈 병을 채운다
    if (full)
      frames.push([FULL_JAR_MS, { stars: n + 1, fall: null, fullJar: false }]);
  }
  return frames;
}

// 별이 떨어진 뒤, 병이 가득 찼을 때, 빈 병 안내, 이름에 답한 뒤(새 이름·그대로)
export type PetCueKind = 'stars' | 'full' | 'empty' | 'named' | 'kept';
// 펫이 할 말. 새 말마다 id가 바뀐다
export type PetCue = { id: number; kind: PetCueKind; line: string };

export type StarDrop = {
  // 보일 별 수. 처음 받은 방으로 정하기 전에는 null이다
  stars: number | null;
  fall: JarFall | null;
  fullJar: boolean;
  // 별을 떨어뜨리는 중인지
  dropping: boolean;
  // 펫이 아직 하지 않은 말. 펫이 말을 시작하면 cueShown으로 알려 다시 하지 않게 한다(탭을 바꿔 펫을 다시 그려도)
  cue: PetCue | null;
  cueShown: (id: number) => void;
  // 받은 방으로 떨어뜨릴 별을 정했는지. 정하기 전에는 펫이 이름을 묻지 않는다(별이 먼저 떨어진다)
  ready: boolean;
  // 펫이 물은 이름에 답하면 부른다. 고맙다고 하고, 미룬 빈 병 안내가 있으면 그 말이 끝난 뒤 한다
  answered: (answer: 'named' | 'kept') => void;
};

type Args = {
  userId: number | null;
  // 받은 방. 새로 받을 때마다 새 값이다
  room: { stars: number } | null;
  // 탭이 보이는지. 다른 탭으로 가면 떨어뜨리기를 멈추고 돌아와서 새로 받은 방으로 다시 정한다
  focused: boolean;
  // 동작 줄이기. 켜져 있으면 떨어뜨리지 않고 말만 한다
  reduce: boolean;
  // 펫이 이름을 묻는 중인지. 그동안 빈 병 안내는 answered까지 미룬다
  holdEmpty: boolean;
};

type Timer = ReturnType<typeof setTimeout>;

export function useStarDrop({
  userId,
  room,
  focused,
  reduce,
  holdEmpty,
}: Args): StarDrop {
  // 마지막으로 정한 별 수. 새로 받은 방으로 정하기 전에는 앞의 값을 그대로 보인다
  const [settled, setSettled] = useState<number | null>(null);
  const [frame, setFrame] = useState<DropFrame | null>(null);
  const [cue, setCue] = useState<PetCue | null>(null);
  const [shown, setShown] = useState(0);
  // 바로 앞 말과 말 번호
  const last = useRef<{ line: string | null; id: number }>({
    line: null,
    id: 0,
  });
  // 다른 탭으로 갈 때 받아 둔 방. 돌아와서 새로 받기 전에는 이 방으로 정하지 않는다
  const stale = useRef<Args['room']>(null);
  // 탭으로 온 뒤 아직 정하지 않았는지. 빈 병 안내는 탭으로 올 때 한 번만 한다(꾸미기에서 물건을 놓아 다시 받을 때는 하지 않는다)
  const first = useRef(true);
  // 떨어뜨릴 별을 정한 방. 새 방을 받거나 탭을 떠나면 비운다
  const [decided, setDecided] = useState<Args['room']>(null);
  // 이름을 묻느라 미룬 빈 병 안내와, 이름에 답한 말 뒤에 그 안내를 할 타이머
  const emptyHeld = useRef(false);
  const emptyTimer = useRef<Timer>(undefined);

  function say(kind: PetCueKind, count = 0) {
    const choices =
      kind === 'empty'
        ? EMPTY_LINES
        : kind === 'full'
          ? FULL_LINES
          : kind === 'named'
            ? NAMED_LINES
            : kind === 'kept'
              ? KEPT_LINES
              : starLines(count);
    const line = pickOne(choices, last.current.line);
    last.current = { line, id: last.current.id + 1 };
    setCue({ id: last.current.id, kind, line });
  }

  const sayEmpty = useEffectEvent(() => {
    if (holdEmpty) emptyHeld.current = true;
    else say('empty');
  });

  useEffect(() => {
    if (focused) return;
    stale.current = room;
    first.current = true;
    emptyHeld.current = false;
    clearTimeout(emptyTimer.current);
  }, [focused, room]);

  useEffect(() => () => clearTimeout(emptyTimer.current), []);

  useEffect(() => {
    if (!focused || !room || userId === null || room === stale.current) return;
    const stars = room.stars;
    const firstHere = first.current;
    first.current = false;
    let timer: Timer | undefined;
    let cancelled = false;

    void loadSeenStars(userId).then((seen) => {
      if (cancelled) return;
      // 떨어뜨리기 전에 저장해서, 떨어지는 중에 다른 탭으로 가도 다시 떨어지지 않는다
      if (seen !== stars) void saveSeenStars(userId, stars);
      setSettled(stars);
      setDecided(room);
      const plan = planDrop(seen, stars);
      if (!plan) {
        if (firstHere && stars === 0) sayEmpty();
        return;
      }
      const kind =
        Math.floor(plan.to / JAR_CAPACITY) >
        Math.floor(plan.from / JAR_CAPACITY)
          ? 'full'
          : 'stars';
      const count = plan.to - plan.from;
      if (reduce) {
        say(kind, count);
        return;
      }
      const frames = dropFrames(plan);
      let i = 0;
      let shown = plan.from;
      const next = () => {
        if (i === frames.length) {
          setFrame(null);
          say(kind, count);
          return;
        }
        const frame = frames[i++][1];
        setFrame(frame);
        // 별이 쌓일 때 톡. 빠르게 많이 떨어지면 마지막 별만
        if (frame.stars > shown) {
          shown = frame.stars;
          if (count <= 3 || shown === plan.to) tapHaptic();
        }
        timer = setTimeout(next, i < frames.length ? frames[i][0] : LAND_MS);
      };
      setFrame({ stars: plan.from, fall: null, fullJar: false });
      timer = setTimeout(next, frames[0][0]);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setFrame(null);
      setDecided(null);
    };
  }, [room, focused, userId, reduce]);

  function answered(answer: 'named' | 'kept') {
    say(answer);
    if (!emptyHeld.current) return;
    emptyHeld.current = false;
    clearTimeout(emptyTimer.current);
    emptyTimer.current = setTimeout(() => say('empty'), BUBBLE_MS);
  }

  return {
    stars: frame?.stars ?? settled,
    fall: frame?.fall ?? null,
    fullJar: frame?.fullJar ?? false,
    dropping: frame !== null,
    cue: focused && cue && cue.id !== shown ? cue : null,
    cueShown: setShown,
    ready: focused && room !== null && decided === room,
    answered,
  };
}
