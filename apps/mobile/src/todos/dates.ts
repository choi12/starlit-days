// 할 일 화면이 쓰는 YYYY-MM-DD 날짜 계산(더하기, 요일, 주와 달력 칸)과 한국어 이름. 오늘은 서버가 정해 준다
const DAY_MS = 24 * 60 * 60_000;

// ISO 요일 순서(월요일 1 ~ 일요일 7)의 이름
export const WEEKDAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];
export const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

export function addDays(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) + days * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

// 월요일 1 ~ 일요일 7
export function isoWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
}

// 그 날이 든 주의 월요일. 날짜 줄과 달력은 월요일부터다
export function mondayOf(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

function monthDay(date: string): string {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;
}

// 11월 18일 수요일
export function dateLabel(date: string): string {
  return `${monthDay(date)} ${WEEKDAY_NAMES[isoWeekday(date) - 1]}요일`;
}

// 11월 18일
export function shortDateLabel(date: string): string {
  return monthDay(date);
}

// 매일, 매주 월·수·금
export function repeatLabel(weekdays: readonly number[]): string {
  if (weekdays.length === ALL_WEEKDAYS.length) return '매일';
  return `매주 ${weekdays.map((day) => WEEKDAY_NAMES[day - 1]).join('·')}`;
}

// YYYY-MM 달을 앞뒤로 옮긴다
export function addMonths(month: string, months: number): string {
  const [year, index] = month.split('-').map(Number);
  const moved = new Date(Date.UTC(year, index - 1 + months, 1));
  return moved.toISOString().slice(0, 7);
}

// 2026년 11월
export function monthLabel(month: string): string {
  return `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
}

// 달력의 주 줄들. 월요일부터이고 그 달이 아닌 칸은 null이다
export function monthWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const days: (string | null)[] = Array(isoWeekday(first) - 1).fill(null);
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) {
    days.push(date);
  }
  while (days.length % 7) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, week) =>
    days.slice(week * 7, week * 7 + 7),
  );
}
