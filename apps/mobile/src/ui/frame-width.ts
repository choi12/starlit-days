// 넓은 화면의 앱 틀 크기. 웹은 휴대폰 모양 틀(frame.web.tsx), iOS·Android는 휴대폰 비율 상자(frame.tsx)다. 플랫폼 파일끼리 같이 쓰려고 따로 둔다
export const PHONE_WIDTH = 390;
export const PHONE_HEIGHT = 844;
// 화면 둘레의 휴대폰 몸체 두께(웹)
export const PHONE_BEZEL = 12;
// 틀 둘레로 남기는 바깥 여백
export const PHONE_MARGIN = 24;
// 이보다 좁은 창은 휴대폰으로 보고 틀 없이 화면 전체에 그린다. Android 창 크기 클래스의 compact 폭(600dp 미만, 세로로 든 휴대폰의 99.96%)이다.
// 웹(휴대폰 브라우저)과 iOS·Android(태블릿·펼친 폴드가 아니면) 모두 같다. iPad는 아이폰 크기로 뜬다(ios.supportsTablet 기본 false)
const MIN_FRAMED_WIDTH = 600;
// iOS·Android 넓은 화면의 휴대폰 비율 상자 최대 폭
export const BOX_MAX_WIDTH = 480;

export type Size = { width: number; height: number };

// 웹 휴대폰 틀을 창에 맞추는 배율. 화면은 늘 390×844이고 창이 작으면 몸체까지 통째로 줄인다. 틀 없이 그릴 창이면 null
export function phoneScale(window: Size): number | null {
  if (window.width < MIN_FRAMED_WIDTH) return null;
  return Math.min(
    1,
    (window.height - 2 * PHONE_MARGIN) / (PHONE_HEIGHT + 2 * PHONE_BEZEL),
    (window.width - 2 * PHONE_MARGIN) / (PHONE_WIDTH + 2 * PHONE_BEZEL),
  );
}

// iOS·Android 넓은 화면(태블릿·펼친 폴드)의 휴대폰 비율 상자. 폭은 480까지이고 세로는 폭의 844/390배이며, 쓸 수 있는 높이(시스템 막대와
// 여백을 뺀 것)에 들어가게 줄인다. 휴대폰(600dp 미만)이면 null
export function phoneBox(
  windowWidth: number,
  availableHeight: number,
): Size | null {
  if (windowWidth < MIN_FRAMED_WIDTH) return null;
  const width = Math.min(
    BOX_MAX_WIDTH,
    Math.floor((availableHeight * PHONE_WIDTH) / PHONE_HEIGHT),
  );
  return { width, height: Math.round((width * PHONE_HEIGHT) / PHONE_WIDTH) };
}
