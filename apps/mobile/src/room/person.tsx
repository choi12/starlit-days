// 방 장면의 사람. 깜빡이고 가끔 웃고 펫 쪽으로 고개를 돌리며, 펫이 옆에 오면 웃으며 콩콩 뛴다(useCheer)
import { avatarPerson, heart, type Avatar } from '@starlit-days/pixel-art';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ViewStyle } from 'react-native';
import { Frames, useCycle } from './frames';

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
// 콩콩 뛸 때와 응원할 때 머리 위에 뜨는 하트
export const HEART = heart();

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
