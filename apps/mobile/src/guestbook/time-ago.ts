// 방명록 글을 쓴 때를 기기 시각으로 「방금」·「n분 전」·「n시간 전」·「n일 전」으로 나타낸다
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function timeAgo(createdAt: string, now: number): string {
  // 기기 시계가 서버보다 늦어 쓴 때가 앞날이면 음수라 「방금」이다
  const elapsed = now - Date.parse(createdAt);
  if (elapsed < MINUTE_MS) return '방금';
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)}분 전`;
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)}시간 전`;
  return `${Math.floor(elapsed / DAY_MS)}일 전`;
}
