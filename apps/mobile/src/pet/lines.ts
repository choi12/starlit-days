// 펫이 말풍선으로 하는 말 목록과, 바로 앞에 고른 것을 피해 하나를 고르는 함수. 다정한 반말로 쓰고 네 펫이 같이 쓴다
import { PET_KINDS, type PetKind } from '@starlit-days/pixel-art';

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

// 「오늘」에서 할 일을 체크하면 하는 말
export const CHECK_LINES = [
  '잘했어!',
  '별 하나 들어왔어!',
  '오늘도 해냈네',
  '하나 끝! 멋져',
  '차근차근 잘하고 있어',
  '와, 해냈다!',
] as const;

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

// 별이 떨어지다 병 하나가 가득 찼을 때 하는 말
export const FULL_LINES = [
  '병 하나가 가득 찼어!',
  '와, 별이 병에 꽉 찼다!',
  '반짝반짝 별 병 완성!',
] as const;

// 별이 하나도 없는 회원에게 「내 방」에서 하는 말(빈 병 안내)
export const EMPTY_LINES = [
  '할 일을 끝내면 저 병에 별이 들어와!',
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

// 말하는 이로 보일 펫 이름. 아직 회원이 짓지 않아서 기본 이름이다
export const petName = (kind: PetKind): string => PET_KINDS[kind].name;
