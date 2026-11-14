// 관리자 화면의 숫자·시각 표시. 시각은 서버가 UTC로 주고 화면은 한국 시간으로 보여 준다
export const count = new Intl.NumberFormat('ko-KR');

export const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'medium',
  timeStyle: 'medium',
});
