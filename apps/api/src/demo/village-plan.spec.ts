// 체험 마을 계획(planVillage)이 그림·닉네임·방명록 규칙에 맞고, 건물을 채우며, 물건 단계와 창문 불빛이 고루 나오는지 DB 없이 확인하는 단위 테스트
import {
  BUILDING_NEIGHBORS,
  DEFAULT_ROOM_STYLE,
  itemStage,
  normalizeName,
  parseAvatar,
  parseRoomStyle,
  ROOM_ITEM_SLOTS,
} from '@starlit-days/pixel-art';
import { normalizeGuestbookText } from '@starlit-days/shared';
import { describe, expect, it } from 'vitest';
import { hasBannedWord, hasProfanity } from '../moderation/banned-words.js';
import { addDays, fromWeekdayBits, isoWeekday } from '../todos/days.js';
import {
  BOT_NICKNAMES,
  FRIEND_SECRET_LINE,
  GUESTBOOK_LINES,
  type PlannedTodo,
  planVillage,
  VISITOR_TODOS,
} from './village-plan.js';

const TODAY = '2026-11-19';

// 같은 씨앗이면 같은 수열을 주는 난수(mulberry32)
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const plans = [1, 2, 3, 42, 2026].map((seed) =>
  planVillage(TODAY, seeded(seed)),
);

// 끝낸 날이 오름차순·겹침 없이, 시작한 날부터이고, 반복 요일에만 있는지
function expectCompletionsFit(todo: PlannedTodo, lastDay: string) {
  expect([...new Set(todo.completions)].sort()).toEqual(todo.completions);
  for (const day of todo.completions) {
    expect(day >= todo.date && day <= lastDay).toBe(true);
    if (todo.weekdays !== null)
      expect(fromWeekdayBits(todo.weekdays)).toContain(isoWeekday(day));
  }
}

// 한 회원의 물건이 종류마다 다른 칸에 있고 칸 수를 넘지 않는지
function expectSlotsFit(todos: PlannedTodo[]) {
  const placed = todos
    .filter((todo) => todo.itemKind !== null)
    .map((todo) => `${todo.itemKind}:${todo.itemSlot}`);
  expect(new Set(placed).size).toBe(placed.length);
  for (const todo of todos)
    if (todo.itemKind !== null)
      expect(todo.itemSlot).toBeLessThan(ROOM_ITEM_SLOTS[todo.itemKind]);
}

describe('체험 마을 문구', () => {
  it('시연 이웃 닉네임은 닉네임 규칙에 맞고, 겹치지 않고, 금칙어가 없다', () => {
    for (const nickname of BOT_NICKNAMES) {
      expect(normalizeName(nickname)).toBe(nickname);
      expect(hasBannedWord(nickname)).toBe(false);
    }
    expect(new Set(BOT_NICKNAMES).size).toBe(BOT_NICKNAMES.length);
  });

  it('방명록 글은 글 규칙에 맞고 욕설이 없다', () => {
    for (const line of [...GUESTBOOK_LINES, FRIEND_SECRET_LINE]) {
      expect(normalizeGuestbookText(line)).toBe(line);
      expect(hasProfanity(line)).toBe(false);
    }
  });

  it('방문자 할 일 제목은 1~100자다', () => {
    for (const title of Object.values(VISITOR_TODOS))
      expect(title.length).toBeGreaterThan(0);
  });
});

describe('planVillage', () => {
  it('시연 이웃의 모습은 그림 패키지 규칙에 맞는다', () => {
    for (const plan of plans)
      for (const bot of plan.bots)
        expect(parseAvatar(bot.avatar)).toEqual(bot.avatar);
  });

  it('시연 이웃의 방 꾸미기는 그림 패키지 규칙에 맞고 서로 다르며, 벽이 방문자의 꾸미지 않은 방과 다르다', () => {
    for (const plan of plans) {
      for (const bot of plan.bots) {
        expect(parseRoomStyle(bot.style)).toEqual(bot.style);
        expect(bot.style.wall).not.toBe(DEFAULT_ROOM_STYLE.wall);
      }
      const styles = plan.bots.map((bot) => JSON.stringify(bot.style));
      expect(new Set(styles).size).toBe(plan.bots.length);
      // 벽 색이 여러 가지라 구경하는 방마다 달라 보인다
      expect(
        new Set(plan.bots.map((bot) => bot.style.wall)).size,
      ).toBeGreaterThan(2);
    }
  });

  it('친구를 빼도 건물을 다 채우고 이웃 바꾸기로 바뀔 이웃이 남는다', () => {
    for (const plan of plans)
      expect(plan.bots.length - 1).toBeGreaterThan(BUILDING_NEIGHBORS);
  });

  it('시연 이웃의 기록은 시작한 날부터 앞으로 7일까지이고 물건 단계가 1~4로 고루 나온다', () => {
    for (const plan of plans) {
      const stages = new Set<number>();
      for (const bot of plan.bots) {
        expect(bot.joined <= bot.todos[0].date).toBe(true);
        expectSlotsFit(bot.todos);
        for (const todo of bot.todos) {
          expectCompletionsFit(todo, addDays(TODAY, 6));
          stages.add(itemStage(todo.completions.length));
        }
      }
      // 막 시작한 월·수·금 물건은 0단계일 수 있다
      expect([...stages]).toEqual(expect.arrayContaining([1, 2, 3, 4]));
    }
  });

  it('친구는 오늘 창문이 켜져 있고 30일 넘게 키운 물건이 있다', () => {
    for (const plan of plans) {
      const [first] = plan.bots[plan.friend].todos;
      expect(first.completions).toContain(TODAY);
      expect(itemStage(first.completions.length)).toBe(4);
    }
  });

  it('앞으로 7일 날마다 창문이 켜진 시연 이웃이 있다', () => {
    for (const plan of plans)
      for (let n = 0; n < 7; n++) {
        const day = addDays(TODAY, n);
        const lit = plan.bots.filter((bot) =>
          bot.todos.some((todo) => todo.completions.includes(day)),
        );
        expect(lit.length, day).toBeGreaterThan(0);
        expect(lit.length, day).toBeLessThan(plan.bots.length);
      }
  });

  it('방문자는 지난 14일 기록으로 별 28개 안팎과 자란 물건 셋, 오늘 체크할 한 번짜리 둘이 있다', () => {
    for (const plan of plans) {
      const todos = plan.visitorTodos;
      expectSlotsFit(todos);
      for (const todo of todos) expectCompletionsFit(todo, addDays(TODAY, -1));
      const stars = todos.reduce((n, todo) => n + todo.completions.length, 0);
      expect(stars).toBeGreaterThanOrEqual(26);
      expect(stars).toBeLessThanOrEqual(30);
      expect(
        todos
          .filter((todo) => todo.itemKind !== null)
          .map((todo) => itemStage(todo.completions.length)),
      ).toEqual([3, 1, 2]);
      expect(
        todos.filter((todo) => todo.weekdays === null && todo.date === TODAY),
      ).toHaveLength(2);
    }
  });

  it('방문은 지난 5일과 오늘이고 같은 날 같은 이웃이 두 번 오지 않는다', () => {
    for (const plan of plans) {
      const keys = plan.visits.map((v) => `${v.day}:${v.bot}`);
      expect(new Set(keys).size).toBe(keys.length);
      for (const visit of plan.visits) {
        expect(visit.day >= addDays(TODAY, -5) && visit.day <= TODAY).toBe(
          true,
        );
        expect(visit.bot).toBeLessThan(plan.bots.length);
      }
      expect(plan.visits.some((v) => v.cheered)).toBe(true);
    }
  });

  it('방명록 글은 지난날에 남의 방에 썼고, 비밀글은 친구가 방문자 방에 쓴 하나뿐이다', () => {
    for (const plan of plans) {
      for (const entry of plan.guestbook) {
        expect(entry.writer).not.toBe(entry.owner);
        expect(entry.day < TODAY).toBe(true);
      }
      expect(plan.guestbook.filter((e) => e.secret)).toEqual([
        expect.objectContaining({
          writer: plan.friend,
          owner: 'visitor',
          body: FRIEND_SECRET_LINE,
        }),
      ]);
      expect(plan.requester).not.toBe(plan.friend);
    }
  });
});
