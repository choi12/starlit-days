// 펫을 눌렀을 때의 반응(폴짝·하트·같이 콩콩·졸다 깨기)과 펫이 하는 말의 마디 시간표, 마디마다 펫 자세와 말풍선을 정하는 표
import { BUBBLE_MS } from '../pet/lines';
import { POSE } from './pet-sprite';
import type { PetCueKind } from './star-drop';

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

// 펫을 누른 반응이나 펫이 하는 말(cue). still이면 동작 줄이기라 움직이지 않는다
export type Reaction = {
  id: number;
  kind: ReactionKind | PetCueKind;
  line: string;
  still: boolean;
};

// 펫이 하는 말(cue)인지. 동작 없이 말만 한다
export const isCue = (kind: Reaction['kind']): kind is PetCueKind =>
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
