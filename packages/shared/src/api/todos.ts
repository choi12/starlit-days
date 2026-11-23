// 할 일 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { RoomItemKind } from '@starlit-days/pixel-art';

// date는 한 번짜리면 그날, 반복이면 시작한 날이다. weekdays(월요일 1 ~ 일요일 7)가 null이면 한 번짜리다.
// item은 반복 할 일로 키우는 물건이다(한 번짜리와 물건을 고르기 전에 만든 반복 할 일은 null).
// done은 받은 목록의 날짜에 끝냈는지, sameDay는 그 체크가 그날 한 체크(그날 체크, 물건이 자란다)인지,
// star는 그 체크로 별을 받았는지(그날 체크 가운데 체크한 차례로 하루 10번째까지)다. 끝내지 않았으면 둘 다 false다
export type TodoView = {
  id: number;
  title: string;
  date: string;
  weekdays: number[] | null;
  item: RoomItemKind | null;
  done: boolean;
  sameDay: boolean;
  star: boolean;
};

// today는 서버가 회원의 시간대·하루 시각으로 센 오늘이고, date는 받은 목록의 날이다(모두 YYYY-MM-DD).
// overdue는 오늘 전 날짜인데 끝내지 않은 한 번짜리 할 일(지난 할 일)이다
export type TodoDay = {
  today: string;
  date: string;
  todos: TodoView[];
  overdue: TodoView[];
};
