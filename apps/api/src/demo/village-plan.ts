// 체험 마을에 넣을 시연 이웃(모습·방 꾸미기 포함)과 방문자의 2주치 기록을 정하는 순수 함수와 그 문구. 저장은 DemoService가 한다
import {
  type Avatar,
  BOTTOM_COLORS,
  COLORS,
  DEFAULT_ROOM_STYLE,
  PET_KINDS,
  ROOM_CURTAINS,
  ROOM_FLOORS,
  ROOM_ITEM_KINDS,
  ROOM_PATTERNS,
  ROOM_RUGS,
  ROOM_WALLS,
  type RoomItemKind,
  type RoomStyle,
  SHOES_NAMES,
  SKINS,
  WARDROBE,
} from '@starlit-days/pixel-art';
import { addDays, isoWeekday, toWeekdayBits } from '../todos/days.js';

// 시연 이웃 닉네임. 건물 19칸과 「이웃 바꾸기」로 바뀔 몇 명, 이미 친구인 한 명을 채운다(normalizeName에 맞고 금칙어가 없다)
export const BOT_NICKNAMES = [
  '별빛산책',
  '아침햇살',
  '새벽러너',
  '초코우유',
  '달팽이',
  '민트차',
  '소금빵',
  '구름조각',
  '오늘도맑음',
  '느린거북',
  '파란바다',
  '귤까는중',
  '책벌레',
  '꽃집막내',
  '하루한줄',
  '산들바람',
  '코코아',
  '노을빛',
  '감자칩',
  '포근한밤',
  '작은숲',
  '레몬사탕',
  '뭉게구름',
] as const;

// 시연 이웃이 방문자와 다른 이웃의 방명록에 남긴 글(펫·모습은 방문자가 아직 고르지 않아 말하지 않는다)
export const GUESTBOOK_LINES = [
  '방이 정말 아늑해요. 저도 화분 키워 봐야겠어요!',
  '오늘도 할 일 다 하셨네요. 응원하고 가요!',
  '별이 벌써 이렇게 많아요? 대단해요!',
  '지나가다 들렀어요. 좋은 하루 보내세요.',
  '창문 불빛 보고 놀러 왔어요. 오늘도 힘내요!',
  '꾸준함이 보여요. 저도 자극받고 가요.',
] as const;

// 이미 친구인 시연 이웃이 방문자 방명록에 남긴 비밀글
export const FRIEND_SECRET_LINE =
  '우리끼리 얘긴데, 요즘 꾸준한 거 진짜 멋져요.';

// 방문자의 할 일. 반복 셋은 지난 14일 기록과 키운 물건이 있고, 한 번짜리 둘은 오늘 체크해 보도록 비워 둔다
export const VISITOR_TODOS = {
  water: '물 한 잔 마시기',
  stretch: '스트레칭 10분',
  diary: '자기 전 일기 쓰기',
  read: '책 10쪽 읽기',
  air: '방 환기하기',
} as const;

// 시연 이웃의 반복 할 일 제목(다른 회원에게 보이지 않는다)
const BOT_TODO_TITLES = ['산책하기', '물 마시기', '스트레칭', '책 읽기'];

// 0번 시연 이웃은 이미 친구, 1번은 방문자에게 친구 신청을 보냈다
const FRIEND = 0;
const REQUESTER = 1;
// 시연 이웃이 끝낸 지난 날 수. 키울 물건 단계(1·7·14·30일)가 고루 보이게 돌려 가며 고른다.
// 방문자가 가장 먼저 찾아갈 친구(0번)는 30일 넘게 키운 방이다
const BOT_PAST_DAYS = [31, 2, 5, 9, 12, 16, 21, 34];
// 앞으로 7일(오늘 포함) 동안 날마다 창문이 켜지는 시연 이웃의 몫
const LIT_SHARE = 0.6;
// 방문자 기록을 채우는 지난 날 수
const VISITOR_DAYS = 14;

const EVERY_DAY = toWeekdayBits([1, 2, 3, 4, 5, 6, 7]);
const MON_WED_FRI = toWeekdayBits([1, 3, 5]);

export interface PlannedTodo {
  title: string;
  // 한 번짜리는 그날, 반복은 시작한 날
  date: string;
  weekdays: number | null;
  itemKind: RoomItemKind | null;
  itemSlot: number | null;
  // 끝낸 날들(오름차순). 시연 이웃은 앞으로 7일치도 들어 있다
  completions: string[];
}

export interface PlannedBot {
  nickname: string;
  avatar: Avatar;
  style: RoomStyle;
  // 가입한 날
  joined: string;
  todos: PlannedTodo[];
}

export interface VillagePlan {
  bots: PlannedBot[];
  visitorTodos: PlannedTodo[];
  // 방문자 방에 놀러 온 시연 이웃(bots 번호)과 그날 응원했는지
  visits: { bot: number; day: string; cheered: boolean }[];
  // owner가 'visitor'면 방문자 방명록, 숫자면 그 시연 이웃의 방명록
  guestbook: {
    writer: number;
    owner: number | 'visitor';
    day: string;
    body: string;
    secret: boolean;
  }[];
  // 이미 친구인 시연 이웃(건물에서 빠진다)과 방문자에게 친구 신청을 보낸 시연 이웃
  friend: number;
  requester: number;
}

// today는 방문자 기기 시간대의 오늘(YYYY-MM-DD), random은 [0, 1) 난수(테스트는 고정값을 넣는다)
export function planVillage(today: string, random: () => number): VillagePlan {
  const pick = <T>(list: readonly T[]): T =>
    list[Math.floor(random() * list.length)];
  const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
  // 시연 이웃의 방 꾸미기는 서로 다르고, 벽은 방문자의 꾸미지 않은 방과 다르다(구경할 때 방마다 달라 보이게)
  const walls = keys(ROOM_WALLS).filter((w) => w !== DEFAULT_ROOM_STYLE.wall);
  const usedStyles = new Set<string>();
  const roomStyle = (): RoomStyle => {
    for (;;) {
      const style: RoomStyle = {
        wall: pick(walls),
        pattern: pick(keys(ROOM_PATTERNS)),
        floor: pick(keys(ROOM_FLOORS)),
        rug: pick(keys(ROOM_RUGS)),
        curtain: pick(keys(ROOM_CURTAINS)),
      };
      const key = Object.values(style).join();
      if (usedStyles.has(key)) continue;
      usedStyles.add(key);
      return style;
    }
  };

  const bots = BOT_NICKNAMES.map((nickname, i): PlannedBot => {
    const sex = random() < 0.5 ? 'm' : 'f';
    const wardrobe = WARDROBE[sex];
    const avatar: Avatar = {
      sex,
      skin: pick(keys(SKINS)),
      hair: pick(wardrobe.hair),
      hairColor: pick(keys(COLORS)),
      top: pick(wardrobe.top),
      topColor: pick(keys(COLORS)),
      bottom: pick(wardrobe.bottom),
      bottomColor: pick(keys(BOTTOM_COLORS)),
      shoes: pick(keys(SHOES_NAMES)),
      shoesColor: pick(keys(COLORS)),
      pet: pick(keys(PET_KINDS)),
    };
    const style = roomStyle();
    const pastDays = BOT_PAST_DAYS[i % BOT_PAST_DAYS.length];
    const start = addDays(today, -pastDays);
    // 앞으로 7일(오늘 포함) 가운데 창문이 켜지는 날. 친구는 친구 목록에서 처음 볼 때 불이 켜져 있게 오늘은 늘 켠다
    const future = [0, 1, 2, 3, 4, 5, 6]
      .filter((n) => (i === FRIEND && n === 0) || random() < LIT_SHARE)
      .map((n) => addDays(today, n));
    const kinds = shuffled(ROOM_ITEM_KINDS, random);
    const todos: PlannedTodo[] = [
      {
        title: pick(BOT_TODO_TITLES),
        date: start,
        weekdays: EVERY_DAY,
        itemKind: kinds[0],
        itemSlot: 0,
        completions: [...range(start, addDays(today, -1)), ...future],
      },
    ];
    // 셋에 하나는 월·수·금 할 일로 물건을 하나 더 키운다
    if (i % 3 === 0) {
      todos.push({
        title: pick(BOT_TODO_TITLES),
        date: start,
        weekdays: MON_WED_FRI,
        itemKind: kinds[1],
        itemSlot: 0,
        completions: range(start, addDays(today, -1)).filter((d) =>
          [1, 3, 5].includes(isoWeekday(d)),
        ),
      });
    }
    return {
      nickname,
      avatar,
      style,
      joined: addDays(start, -Math.floor(random() * 6)),
      todos,
    };
  });

  const start = addDays(today, -VISITOR_DAYS);
  const past = range(start, addDays(today, -1));
  const visitorTodos: PlannedTodo[] = [
    {
      title: VISITOR_TODOS.water,
      date: start,
      weekdays: EVERY_DAY,
      itemKind: 'pot',
      itemSlot: 0,
      completions: past,
    },
    {
      title: VISITOR_TODOS.stretch,
      date: start,
      weekdays: MON_WED_FRI,
      itemKind: 'shoes',
      itemSlot: 0,
      completions: past.filter((d) => [1, 3, 5].includes(isoWeekday(d))),
    },
    {
      title: VISITOR_TODOS.diary,
      date: start,
      weekdays: EVERY_DAY,
      itemKind: 'shelf',
      itemSlot: 0,
      // 빠진 날도 있는 2주(10일 끝내 책장이 7일 단계다)
      completions: past.filter((_, n) => n % 7 !== 2 && n % 7 !== 5),
    },
    oneTime(VISITOR_TODOS.read, today),
    oneTime(VISITOR_TODOS.air, today),
  ];

  // 친구가 아닌 이웃들이 방문·방명록을 나눠 맡는다
  const friend = FRIEND;
  const requester = REQUESTER;
  const others = shuffled(
    bots.map((_, i) => i).filter((i) => i !== friend),
    random,
  );

  // 지난 5일과 오늘, 날마다 1~3명이 놀러 왔고 절반쯤 응원했다. 친구는 어제 와서 응원했다
  const visits: VillagePlan['visits'] = [
    { bot: friend, day: addDays(today, -1), cheered: true },
  ];
  let next = 0;
  for (let n = -5; n <= 0; n++) {
    const count = 1 + Math.floor(random() * 3);
    for (let k = 0; k < count; k++) {
      const bot = others[next++ % others.length];
      visits.push({ bot, day: addDays(today, n), cheered: random() < 0.5 });
    }
  }

  const lines = shuffled(GUESTBOOK_LINES, random);
  const guestbook: VillagePlan['guestbook'] = [
    // 방문자 방명록: 지난 4일 동안 네 명, 어제 친구의 비밀글
    ...[0, 1, 2, 3].map((k) => ({
      writer: others[k],
      owner: 'visitor' as const,
      day: addDays(today, -4 + k),
      body: lines[k],
      secret: false,
    })),
    {
      writer: friend,
      owner: 'visitor',
      day: addDays(today, -1),
      body: FRIEND_SECRET_LINE,
      secret: true,
    },
    // 여섯 명의 방에 다른 시연 이웃이 남긴 글 하나씩
    ...[4, 5, 6, 7, 8, 9].map((k) => ({
      writer: others[k + 6],
      owner: others[k],
      day: addDays(today, -(k - 3)),
      body: lines[k % lines.length],
      secret: false,
    })),
  ];

  return { bots, visitorTodos, visits, guestbook, friend, requester };
}

function oneTime(title: string, date: string): PlannedTodo {
  return {
    title,
    date,
    weekdays: null,
    itemKind: null,
    itemSlot: null,
    completions: [],
  };
}

// from부터 to까지(둘 다 포함) 날짜
function range(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
