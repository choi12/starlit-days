// 이웃 방 방명록 글의 규칙. 앱(남은 글자 수, 보내기 전 검사)과 서버가 같이 쓴다

// 글 하나에 쓸 수 있는 글자 수(코드 포인트). DB 칸 varchar(50)도 같은 기준으로 센다
export const GUESTBOOK_MAX_LENGTH = 50;

// 한 줄로 맞춘 글. NFC로 모으고, 줄바꿈을 포함한 공백 묶음을 띄어쓰기 하나로 바꾸고, 앞뒤 공백을 지운다
export function flattenGuestbookText(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

// 글자 수(코드 포인트 수). 서로게이트 둘로 쓰는 이모지(🌟)도 한 글자이고, 피부색·ZWJ로 이은 이모지(👍🏻)는 이은 글자마다 센다
export function guestbookLength(text: string): number {
  return [...text].length;
}

// 보이지 않거나 글의 방향을 바꾸는 글자(유니코드 Default_Ignorable_Code_Point). 폭 없는 공백(U+200B),
// 방향 제어 문자(U+202E 등), 한글 채움 문자(U+3164 등), 태그 문자(U+E0020~E007F) 등이다
const INVISIBLE = /\p{Default_Ignorable_Code_Point}/u;
// 앞 글자에 붙는 결합 문자(악센트, 키캡 테두리 등). 이것만으로는 보이는 글자가 아니다
const MARK = /\p{M}/u;
const isTag = (code: number) => code >= 0xe0020 && code <= 0xe007f;

// 보이지 않는 글자 가운데 이모지를 잇는 것. 여러 이모지를 하나로 잇는 ZWJ(U+200D, 가족 이모지 등),
// 이모지·글자 모양 고르기(U+FE0F·FE0E, 빨간 하트 등), 검은 깃발(U+1F3F4) 뒤에 이어지는 태그 문자(잉글랜드·스코틀랜드·웨일스 깃발)다
function joinsEmoji(code: number, prev: number): boolean {
  if (code === 0x200d || code === 0xfe0e || code === 0xfe0f) return true;
  return isTag(code) && (prev === 0x1f3f4 || (isTag(prev) && prev !== 0xe007f));
}

// 회원이 쓴 글을 한 줄로 맞춰 돌려준다. 50자를 넘거나, 보이는 글자(띄어쓰기·결합 문자·이모지를 잇는 글자 말고)가
// 없거나, 제어 문자나 짝 없는 서로게이트(MySQL utf8mb4에 저장할 수 없다), 이모지를 잇지 않는 보이지 않는 글자가 있으면 null이다
export function normalizeGuestbookText(value: string): string | null {
  const text = flattenGuestbookText(value);
  let length = 0;
  let visible = false;
  let prev = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (
      code < 0x20 ||
      (code >= 0x7f && code < 0xa0) ||
      (code >= 0xd800 && code <= 0xdfff)
    )
      return null;
    if (INVISIBLE.test(char)) {
      if (!joinsEmoji(code, prev)) return null;
    } else if (char !== ' ' && !MARK.test(char)) visible = true;
    prev = code;
    length++;
  }
  return visible && length <= GUESTBOOK_MAX_LENGTH ? text : null;
}
