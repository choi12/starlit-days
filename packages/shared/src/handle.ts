// 친구를 찾는 핸들(@아이디)의 규칙. 앱(입력 칸)과 서버(저장·검색)가 같이 쓴다

export const HANDLE_MIN_LENGTH = 4;
export const HANDLE_MAX_LENGTH = 15;

// 영문·숫자·밑줄만 받는다. 소문자로 바꾸기 전에 보므로 소문자로 바꾸면 영문이 되는 다른 글자(켈빈 기호 K 등)도 받지 않는다
const HANDLE = new RegExp(
  `^[A-Za-z0-9_]{${HANDLE_MIN_LENGTH},${HANDLE_MAX_LENGTH}}$`,
);

// 회원이 넣은 핸들을 저장·비교하는 꼴로 바꾼다. 앞뒤 공백과 맨 앞의 @ 하나를 떼고 소문자로 바꾼다.
// 규칙에 맞지 않으면 null이다
export function normalizeHandle(value: string): string | null {
  const handle = value.trim().replace(/^@/, '');
  return HANDLE.test(handle) ? handle.toLowerCase() : null;
}
