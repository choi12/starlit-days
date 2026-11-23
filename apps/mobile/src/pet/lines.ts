// 펫이 말풍선으로 하는 말 목록과, 바로 앞에 고른 것을 피해 하나를 고르는 함수. 다정한 반말로 쓰고 네 펫이 같이 쓴다
import { PET_KINDS, type PetKind } from '@starlit-days/pixel-art';
import type { PetNames } from '@starlit-days/shared';

// 말풍선 하나가 떠 있는 시간(ms). 이름을 묻는 말풍선만 누를 때까지 떠 있다
export const BUBBLE_MS = 2600;

// 「내 방」에서 펫을 누르면 하는 말(폴짝·하트·같이 콩콩)
export const TAP_LINES = [
  '불렀어?',
  '히히, 간지러워!',
  '나 여기 있어!',
  '같이 있어서 좋아',
  '오늘 기분은 어때?',
  '쉬엄쉬엄 해도 돼',
  '우리 방 좋다!',
  '나랑 놀자!',
  '물 한 잔 마셨어?',
  '오늘도 고마워',
] as const;

// 졸다가 깨서 하는 말
export const DOZE_LINES = [
  '앗, 안 졸았어!',
  '음냐... 왔어?',
  '깜빡 잠들었네',
] as const;

// 「할 일」에서 할 일을 체크하면 하는 말. 어느 날의 체크든 맞는 말이다
export const CHECK_LINES = [
  '잘했어!',
  '하나 끝! 멋져',
  '차근차근 잘하고 있어',
  '와, 해냈다!',
] as const;

// 체크할 때 고를 말. 오늘 날짜의 체크면 오늘 이야기를, 별을 받는 체크면 별 이야기를 더한다
// (지난 날 체크와 하루 10개를 넘은 체크는 별을 받지 않는다)
export function checkLines(today: boolean, star: boolean): readonly string[] {
  return [
    ...CHECK_LINES,
    ...(today ? ['오늘도 해냈네'] : []),
    ...(star ? ['별 하나 들어왔어!'] : []),
  ];
}

// 오늘 할 일을 모두 끝낸 체크에 하는 말
export const ALL_DONE_LINES = [
  '오늘 할 일 다 끝냈어!',
  '오늘 할 일 끝! 푹 쉬어',
] as const;

// 「내 방」에서 그동안 모은 별이 병에 다 떨어진 뒤 하는 말. count는 떨어진 별 수다
export function starLines(count: number): readonly string[] {
  return count === 1
    ? ['별 하나 들어왔어!', '반짝! 별 하나 쏙', '별 하나 더 모였다!']
    : [
        `별 ${count}개 들어왔어!`,
        `반짝반짝, 별 ${count}개!`,
        `별이 ${count}개나 모였어!`,
      ];
}

// 별이 떨어지다 유리병 하나가 가득 찼을 때 하는 말
export const FULL_LINES = [
  '유리병 하나가 가득 찼어!',
  '와, 별이 병에 꽉 찼다!',
  '반짝반짝 별빛 유리병 완성!',
] as const;

// 별이 하나도 없는 회원에게 「내 방」에서 하는 말(빈 병 안내)
export const EMPTY_LINES = [
  '오늘 할 일을 끝내면 저 유리병에 별이 들어와!',
  '할 일 하나에 별 하나! 같이 모아 보자',
] as const;

// 말이나 동작 가운데 하나를 무작위로 고르되, 둘 이상이면 바로 앞에 고른 것(last)은 고르지 않는다
export function pickOne<T>(
  choices: readonly T[],
  last: T | null,
  random: () => number = Math.random,
): T {
  const rest =
    choices.length > 1 ? choices.filter((choice) => choice !== last) : choices;
  return rest[Math.floor(random() * rest.length)];
}

// 말하는 이로 보일 펫 이름. 회원이 지은 이름이 없으면 기본 이름이다
export const petName = (kind: PetKind, names: PetNames = {}): string =>
  names[kind] ?? PET_KINDS[kind].name;

// 아직 이름을 묻지 않은 펫이 「내 방」에서 묻는 말. 답할 때까지 말풍선이 떠 있다.
// 기본 이름은 모두 받침 없이 끝나서 「야」를 붙인다
export const askNameLine = (kind: PetKind): string =>
  `나는 ${PET_KINDS[kind].name}야! 다른 이름으로 불러 줄래?`;

// 새 이름을 지어 주면 하는 말(이름표에 새 이름이 보인다)
export const NAMED_LINES = [
  '새 이름 고마워!',
  '와, 멋진 이름이다!',
  '새 이름 마음에 쏙 들어!',
] as const;

// 「그대로 둘래」를 고르면 하는 말
export const KEPT_LINES = [
  '좋아, 지금 이름 그대로!',
  '응! 이 이름도 좋아',
] as const;
