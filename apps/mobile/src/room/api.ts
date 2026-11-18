// 내 방 api(유리병에 든 별 수, 방에 놓인 키울 물건)와 모은 물건 api(목록, 칸에 놓기·빼기)를 부른다
import type { PlacedItem, RoomItemKind } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// stars는 지금까지 끝낸 할 일 기록 수다. 병 하나에 드는 별 수는 그림 패키지의 JAR_CAPACITY다.
// items는 방의 칸에 놓인 물건과 그 할 일을 끝낸 날 수다. news는 소식 화면에서 본 적 없는 방문·응원이 있는지,
// guestbook은 내 방명록에서 본 적 없는 글이 있는지, friends는 친구 화면에서 본 적 없는 친구 소식이 있는지다
export type Room = {
  stars: number;
  items: PlacedItem[];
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
