// 내 방 api(유리병에 든 별 수, 방에 놓인 키울 물건, 방 꾸미기)와 모은 물건 api(목록, 칸에 놓기·빼기), 방 꾸미기 저장을 부른다
import type {
  PlacedItem,
  RoomItemKind,
  RoomStyle,
  RoomStylePart,
} from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// stars는 지금까지 끝낸 할 일 기록 수다. 병 하나에 드는 별 수는 그림 패키지의 JAR_CAPACITY다.
// items는 방의 칸에 놓인 물건과 그 할 일을 끝낸 날 수다. news는 소식 화면에서 본 적 없는 방문·응원이 있는지,
// guestbook은 내 방명록에서 본 적 없는 글이 있는지, friends는 친구 화면에서 본 적 없는 친구 소식이 있는지다.
// style은 꾸민 방(벽·벽지 무늬·바닥·러그·커튼)이고 꾸미지 않았으면 기본 꾸미기다.
// balance는 보유 별(꾸미기를 사는 데 쓴다. 번 별 − 쓴 별, 0 아래로 내려가지 않는다)이고 unlocks는 산 아이템이다
export type Room = {
  stars: number;
  items: PlacedItem[];
  style: RoomStyle;
  balance: number;
  unlocks: RoomUnlock[];
  news: boolean;
  guestbook: boolean;
  friends: boolean;
};

// 물건을 고른 반복 할 일 하나의 물건. id는 그 할 일의 번호다.
// slot이 null이면 방에 놓이지 않았고, deleted면 그 할 일을 지웠다(물건은 남고 더 자라지 않는다)
export type CollectedItem = {
  id: number;
  title: string;
  kind: RoomItemKind;
  slot: number | null;
  days: number;
  deleted: boolean;
};

export function fetchRoom(token: string): Promise<Room> {
  return request('GET', '/me/room', { token });
}

export async function fetchItems(token: string): Promise<CollectedItem[]> {
  const { items } = await request<{ items: CollectedItem[] }>(
    'GET',
    '/me/items',
    { token },
  );
  return items;
}

// slot이 null이면 방에서 뺀다. 그 칸에 다른 물건이 있으면 서버가 맞바꾼다
export function placeItem(
  token: string,
  id: number,
  slot: number | null,
): Promise<void> {
  return request('PUT', `/me/items/${id}/slot`, { token, body: { slot } });
}

// 별로 산 꾸미기 아이템 하나
export type RoomUnlock = { part: RoomStylePart; name: string };

// 꾸미기 아이템 하나를 별로 산다. 이미 샀으면 그대로 204, 별이 모자라면 409 not-enough-stars다
export function unlockRoomStyle(
  token: string,
  unlock: RoomUnlock,
): Promise<void> {
  return request('POST', '/me/room-style/unlocks', { token, body: unlock });
}

// 꾸미기 화면에서 고른 방을 저장한다. 사지 않은 아이템이 있으면 409 locked다
export function saveRoomStyle(token: string, style: RoomStyle): Promise<void> {
  return request('PUT', '/me/room-style', { token, body: style });
}
