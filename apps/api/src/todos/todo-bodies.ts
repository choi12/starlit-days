// 할 일 만들기·고치기 요청 본문과 경로·쿼리의 날짜를 검사한다
import { ROOM_ITEM_KINDS } from '@starlit-days/pixel-art';
import { z } from 'zod';

// todos.title 칸 길이. MySQL varchar처럼 코드 포인트로 센다(이모지 하나가 한 글자)
export const MAX_TITLE_LENGTH = 100;

const title = z
  .string()
  .trim()
  .min(1)
  .refine((value) => [...value].length <= MAX_TITLE_LENGTH);

// YYYY-MM-DD, 달력에 있는 날짜만
export const isoDate = z.iso.date();

// ISO 요일(월요일 1 ~ 일요일 7)을 겹치지 않게 하나 이상. 「매일」은 일곱 요일 모두다
const weekdays = z
  .array(z.int().min(1).max(7))
  .min(1)
  .max(7)
  .refine((days) => new Set(days).size === days.length);

// 반복 할 일로 키우는 물건 종류
const item = z.enum(ROOM_ITEM_KINDS);

// 한 번짜리는 날짜를, 반복은 요일과 키울 물건을 보낸다. 반복은 오늘부터 시작한다
export const createTodoBody = z.union([
  z.strictObject({ title, date: isoDate }),
  z.strictObject({ title, weekdays, item }),
]);

// 바꿀 칸만 보낸다. 한 번짜리는 날짜를, 반복은 요일과 물건을 바꿀 수 있고 종류는 바꾸지 않는다
export const updateTodoBody = z.strictObject({
  title: title.optional(),
  date: isoDate.optional(),
  weekdays: weekdays.optional(),
  item: item.optional(),
});

export const todoDateQuery = z.object({ date: isoDate.optional() });

export type CreateTodo = z.infer<typeof createTodoBody>;
export type UpdateTodo = z.infer<typeof updateTodoBody>;
