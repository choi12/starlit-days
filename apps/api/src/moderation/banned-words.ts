// 닉네임과 방명록 글에서 거르는 말과 검사 함수. 다른 뜻으로 거의 쓰지 않는 욕설·비하어와 운영자 사칭어만 막고, 애매한 말과 변형은 신고로 처리한다.
// 사칭어는 이름(닉네임)에만 쓴다. 글 안의 「운영자님 고마워요」는 사칭이 아니다

// 어디에 들어 있어도 막는 욕설·비하어. 다른 뜻으로 거의 쓰지 않는 말만 둔다. 소문자로, 띄어쓰기 없이 적는다
export const PROFANITY_ANYWHERE: readonly string[] = [
  // 욕설
  '씨발',
  '씨빨',
  '씨팔',
  '씹새',
  '씹년',
  '씹놈',
  '씹할',
  '씹창',
  '좆',
  '병신',
  '븅신',
  '개새끼',
  '개색기',
  '개색끼',
  '지랄',
  '썅',
  '니애미',
  '니애비',
  '느금마',
  '엠창',
  '미친놈',
  '미친년',
  '창녀',
  '섹스',
  'ㅅㅂ',
  'ㅆㅂ',
  'ㅄ',
  'ㅂㅅ',
  'fuck',
  'shit',
  'bitch',
  'porn',
  // 비하·혐오
  '한남충',
  '김치녀',
  '맘충',
  '틀딱',
  '짱깨',
  '쪽바리',
  '쪽발이',
  'nigger',
  'nigga',
  'faggot',
];

// 어디에 들어 있어도 막는 운영자 사칭어
export const IMPERSONATION_ANYWHERE: readonly string[] = [
  '운영자',
  '운영진',
  '운영팀',
  'starlit',
  '스탈릿',
  '스타릿',
];

// 그 말만 쓸 때 막는 욕설. 보통 말 안에 자주 들어 있어서(「시발점」, 「자지 마」, 「아가씨 바라기」) 들어 있다고 막지 않는다
export const PROFANITY_ALONE: readonly string[] = [
  '시발',
  '씨바',
  '미친',
  '새끼',
  '씹',
  '자지',
  '보지',
  'sex',
  'dick',
  'cock',
  'cunt',
  'pussy',
];

// 그 말만 쓸 때 막는 운영자 사칭어(「시간관리자」, 「공식 좋아」)
export const IMPERSONATION_ALONE: readonly string[] = [
  '관리자',
  '공식',
  'admin',
];

// 비교하는 꼴. NFC로 모으고 소문자로 바꾸고 띄어쓰기를 모두 지운다(「운 영 자」, 「FUCK」)
export function compact(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, '');
}

// 어느 말에 걸렸는지는 응답에 넣지 않는다(피해 쓰는 방법을 알려 주게 된다)
const matches = (
  value: string,
  anywhere: readonly string[],
  alone: readonly string[],
) => alone.includes(value) || anywhere.some((word) => value.includes(word));

// 이름(닉네임)에 막는 말이 있으면 true. 욕설·비하어와 사칭어를 띄어쓰기를 지우고 찾는다.
// 8자 이름이라 띄어쓰기를 지워도 오탐이 드물고 「운 영 자」 같은 사칭을 막는다
export function hasBannedWord(text: string): boolean {
  return matches(
    compact(text),
    [...PROFANITY_ANYWHERE, ...IMPERSONATION_ANYWHERE],
    [...PROFANITY_ALONE, ...IMPERSONATION_ALONE],
  );
}

// 방명록 글에 욕설·비하어가 있으면 true. 띄어쓰기를 지우지 않고 찾는다. 지우면 보통 문장이
// 막힌다(「유리병 신기해요」 → 「병신」, 「씨 발라 먹기」). 그 말만 쓸 때 막는 말은 글 전체가 그 말일 때만 막는다.
// 방명록 규칙은 이모지를 잇는 보이지 않는 글자(ZWJ·모양 고르기)를 받아서, 말 사이에 끼워도 화면에는 같은 말로 보인다.
// 그래서 보이지 않는 글자를 빼고 찾는다
export function hasProfanity(text: string): boolean {
  return matches(
    text
      .normalize('NFC')
      .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
      .toLowerCase()
      .trim(),
    PROFANITY_ANYWHERE,
    PROFANITY_ALONE,
  );
}
