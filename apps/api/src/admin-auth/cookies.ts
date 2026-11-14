// 관리자 쿠키의 이름과 속성, 가드에서 쓰는 쿠키 읽기
import type { CookieSerializeOptions } from '@nestjs/common';

// __Host- 접두사는 Secure·Path=/·Domain 없음을 브라우저가 강제해서, 관리자 호스트에만 붙는다
export const SESSION_COOKIE = '__Host-admin_session';
// 로그인 옵션을 받은 브라우저가 확인 요청에서 같은 챌린지를 쓰게 묶는다
export const LOGIN_CHALLENGE_COOKIE = '__Host-admin_login';

// 만료 시각을 주지 않아 브라우저를 닫으면 지워지는 쿠키가 된다. 시간 제한은 서버가 건다
export const cookieOptions: CookieSerializeOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
};

// 가드는 @Cookies()를 쓸 수 없어서 Cookie 헤더에서 직접 읽는다. 같은 이름이 여럿이면 앞의 것을 쓴다(@Cookies()와 같다).
// 토큰은 base64url이라 따옴표나 퍼센트 인코딩을 풀 일이 없다
export function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  for (const pair of header?.split(';') ?? []) {
    const eq = pair.indexOf('=');
    if (eq !== -1 && pair.slice(0, eq).trim() === name) {
      return pair.slice(eq + 1).trim();
    }
  }
  return undefined;
}
