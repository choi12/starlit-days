// 관리자 화면(채널 지표·접속기록)의 기간(한국 시간 날짜)을 DB에서 찾을 UTC 시각 범위로 바꾼다
import { z } from 'zod';

// 한국은 서머타임이 없어 늘 UTC+9다
const KST = '+09:00';
const DAY_MS = 24 * 60 * 60_000;

const rangeQuery = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

// start는 포함하고 end는 포함하지 않는다. null이면 그쪽 끝을 두지 않는다
export type TimeRange = { start: Date | null; end: Date | null };

// from·to는 YYYY-MM-DD이고 to 날짜를 포함한다. 모양이 틀리거나 from이 to보다 늦으면 null
export function parseRange(query: unknown): TimeRange | null {
  const parsed = rangeQuery.safeParse(query);
  if (!parsed.success) return null;
  const { from, to } = parsed.data;
  if (from && to && from > to) return null;
  return {
    start: from ? kstMidnight(from) : null,
    end: to ? new Date(kstMidnight(to).getTime() + DAY_MS) : null,
  };
}

function kstMidnight(date: string): Date {
  return new Date(`${date}T00:00:00${KST}`);
}

// 접속기록에 남길 기간 설명. parseRange가 받아 준 값에만 쓴다
export function describeRange(query: unknown): string {
  const { from, to } = rangeQuery.parse(query);
  if (!from && !to) return '전체 기간';
  return `${from ?? '처음'} ~ ${to ?? '지금'}`;
}
