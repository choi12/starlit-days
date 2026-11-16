// 회원의 시간대·하루 시각으로 할 일의 오늘을 세고, YYYY-MM-DD 날짜의 요일·반복 요일 비트를 다룬다
const DAY_MS = 24 * 60 * 60_000;

// 그 순간 회원의 오늘(YYYY-MM-DD). 그 시간대의 벽시계가 하루 시각 전이면 아직 전날이다.
// 서머타임으로 시계가 건너뛰거나 한 시간이 겹쳐도 벽시계 기준이라, 하루 시각을 처음 지나는 순간 하루가 바뀐다
export function todayFor(
  now: Date,
  timeZone: string,
  dayStartHour: number,
): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  const date = `${part('year')}-${part('month')}-${part('day')}`;
  return Number(part('hour')) < dayStartHour ? addDays(date, -1) : date;
}

export function addDays(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) + days * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

// ISO 요일. 월요일 1부터 일요일 7까지
export function isoWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
}

// ISO 요일 목록을 todos.weekdays 비트로(월요일 1, 화요일 2, … 일요일 64)
export function toWeekdayBits(weekdays: readonly number[]): number {
  return weekdays.reduce((bits, day) => bits | (1 << (day - 1)), 0);
}

export function fromWeekdayBits(bits: number): number[] {
  return [1, 2, 3, 4, 5, 6, 7].filter((day) => bits & (1 << (day - 1)));
}
