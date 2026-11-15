// 할 일의 하루가 바뀌는 시각 선택지·이름과 기기 시간대를 다룬다

// 자정부터 새벽 6시까지 한 시간 단위(서버 users.day_start_hour와 같은 범위)
export const DAY_START_HOURS = [0, 1, 2, 3, 4, 5, 6];

export function dayStartLabel(hour: number): string {
  return hour === 0 ? '자정' : `새벽 ${hour}시`;
}

// 기기 설정의 시간대 이름(예: Asia/Seoul). Hermes도 iOS·Android 기기 시간대를 따른다
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
