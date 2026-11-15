// 회원이 고른 하루가 바뀌는 시각과 앱이 알린 기기 시간대를 검사한다
import { z } from 'zod';

// 하루가 바뀌는 시각은 자정(0)부터 새벽 6시까지 한 시간 단위로 고른다
export const MAX_DAY_START_HOUR = 6;

// 서버의 Intl이 아는 시간대면 그 이름(대소문자를 맞춘 것), 모르면 null
export function resolveTimeZone(name: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: name,
    }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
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
