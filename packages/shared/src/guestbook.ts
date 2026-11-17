// 이웃 방 방명록 글의 규칙. 앱(남은 글자 수, 보내기 전 검사)과 서버가 같이 쓴다

// 글 하나에 쓸 수 있는 글자 수(코드 포인트). DB 칸 varchar(50)도 같은 기준으로 센다
export const GUESTBOOK_MAX_LENGTH = 50;

// 한 줄로 맞춘 글. NFC로 모으고, 줄바꿈을 포함한 공백 묶음을 띄어쓰기 하나로 바꾸고, 앞뒤 공백을 지운다
export function flattenGuestbookText(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

// 글자 수. 이모지 하나(서로게이트 둘)도 한 글자다
export function guestbookLength(text: string): number {
  return [...text].length;
}

// 회원이 쓴 글을 한 줄로 맞춰 돌려준다. 비었거나, 50자를 넘거나, 제어 문자나 짝 없는 서로게이트
// (MySQL utf8mb4에 저장할 수 없다)가 있으면 null이다
export function normalizeGuestbookText(value: string): string | null {
  const text = flattenGuestbookText(value);
  let length = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (
      code < 0x20 ||
      (code >= 0x7f && code < 0xa0) ||
      (code >= 0xd800 && code <= 0xdfff)
    )
      return null;
    length++;
  }
  return length > 0 && length <= GUESTBOOK_MAX_LENGTH ? text : null;
}
