// 닉네임에서 거르는 말과 검사 함수. 다른 뜻으로 거의 쓰지 않는 욕설·비하어와 운영자 사칭어만 막고, 애매한 말과 변형은 신고로 처리한다

// 어디에 들어 있어도 막는 말. 다른 뜻으로 거의 쓰지 않는 말만 둔다. 소문자로, 띄어쓰기 없이 적는다
export const BANNED_ANYWHERE: readonly string[] = [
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
  // 운영자 사칭
  '운영자',
  '운영진',
  '운영팀',
  'starlit',
  '스탈릿',
  '스타릿',
];

// 그 말만 쓸 때 막는 말. 보통 말 안에 자주 들어 있어서(「시발점」, 「자지 마」, 「아가씨 바라기」, 「시간관리자」) 들어 있다고 막지 않는다
export const BANNED_ALONE: readonly string[] = [
  // 욕설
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
  // 운영자 사칭
  '관리자',
  '공식',
  'admin',
];

// 비교하는 꼴. NFC로 모으고 소문자로 바꾸고 띄어쓰기를 모두 지운다(「운 영 자」, 「FUCK」)
export function compact(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, '');
}

// 막는 말이 있으면 true. 어느 말에 걸렸는지는 응답에 넣지 않는다(피해 쓰는 방법을 알려 주게 된다)
export function hasBannedWord(text: string): boolean {
  const value = compact(text);
  return (
    BANNED_ALONE.includes(value) ||
    BANNED_ANYWHERE.some((word) => value.includes(word))
  );
}
