// 성능 측정 데이터의 회원 수, 재는 회원과 관리자, 그 세션 토큰을 seed.mjs와 bench.mjs가 같이 쓴다
import { createHash } from 'node:crypto';

// 가입한 회원 수. 번호가 10의 배수인 회원(1만 명)이 계속 쓰는 회원이다
export const MEMBERS = 100_000;
// 반년 전에 가입해 계속 쓰는 보통 회원
export const TYPICAL = 50_000;
// 3년 동안 매일 10개씩 그날 체크한 회원(별 세기가 가장 무거운 경우)
export const HEAVY = MEMBERS + 1;
// 측정 데이터가 든 DB인지 bench.mjs가 이 관리자로 알아본다
export const ADMIN_NAME = 'perf-bench';

export function isActive(id) {
  return id % 10 === 0 || id === HEAVY;
}

// 가입 단계(모습·닉네임·하루 시각)를 마치지 않은 회원(5%)
export function isIncomplete(id) {
  return id % 20 === 7;
}

// 측정용 세션 토큰. 앱 토큰처럼 32바이트 base64url이고, 회원 번호로 늘 같은 값을 만든다
export function memberToken(id) {
  return createHash('sha256').update(`perf-member-${id}`).digest('base64url');
}

export const ADMIN_TOKEN = createHash('sha256')
  .update('perf-admin')
  .digest('base64url');
