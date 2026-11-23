// 회원이 고른 하루가 바뀌는 시각과 앱이 알린 기기 시간대를 검사한다
import { z } from 'zod';

// 하루가 바뀌는 시각은 자정(0)부터 새벽 6시까지 한 시간 단위로 고른다
export const MAX_DAY_START_HOUR = 6;

// 실제 시간대의 UTC 오프셋 범위(분)
const MIN_OFFSET_MINUTES = -12 * 60;
const MAX_OFFSET_MINUTES = 14 * 60;

// 서버의 Intl이 아는 시간대면 그 이름(대소문자를 맞춘 것), 모르면 null.
// Intl은 오프셋 꼴(+09:00)을 ±23:59까지 받는데, 실제 시간대가 있는 −12:00~+14:00만 받는다.
// 그래야 회원의 오늘이 UTC 날짜보다 하루까지만 늦어서 30일 지난 기록 지우기가 보이는 날을 지우지 않는다
export function resolveTimeZone(name: string): string | null {
  let resolved: string;
  try {
    resolved = new Intl.DateTimeFormat('en-US', {
      timeZone: name,
    }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
  // Intl은 오프셋을 ±HH:MM으로 맞춰 돌려준다
  const offset = /^([+-])(\d{2}):(\d{2})$/.exec(resolved);
  if (!offset) return resolved;
  const minutes =
    (offset[1] === '-' ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3]));
  return minutes >= MIN_OFFSET_MINUTES && minutes <= MAX_OFFSET_MINUTES
    ? resolved
    : null;
}

export const daySettingsBody = z.object({
  dayStartHour: z.int().min(0).max(MAX_DAY_START_HOUR),
  // 칸 길이(users.time_zone)에 맞춘다. 가장 긴 IANA 이름도 30자 남짓이다
  timeZone: z
    .string()
    .min(1)
    .max(64)
    .transform((value, ctx) => {
      const resolved = resolveTimeZone(value);
      if (resolved === null) {
        ctx.addIssue({ code: 'custom', message: '모르는 시간대' });
        return z.NEVER;
      }
      return resolved;
    }),
});

export type DaySettings = z.infer<typeof daySettingsBody>;
