// 내 방 api(유리병에 든 별 수, 방에 놓인 키울 물건, 방 꾸미기)와 모은 물건 api(목록, 칸에 놓기·빼기, 버리기), 방 꾸미기 저장을 부른다
import type { RoomStyle } from '@starlit-days/pixel-art';
import type {
  CollectedItem,
  CollectedItemList,
  MyRoom,
  RoomUnlock,
} from '@starlit-days/shared';
import { apiPath, request } from '../auth/api';

export function fetchRoom(token: string): Promise<MyRoom> {
  return request('GET', '/me/room', { token });
}

export async function fetchItems(token: string): Promise<CollectedItem[]> {
  const { items } = await request<CollectedItemList>('GET', '/me/items', {
    token,
  });
  return items;
}

// slot이 null이면 방에서 뺀다. 그 칸에 다른 물건이 있으면 서버가 맞바꾼다
export function placeItem(
  token: string,
  id: number,
  slot: number | null,
): Promise<void> {
  return request('PUT', apiPath`/me/items/${id}/slot`, {
    token,
    body: { slot },
  });
}

// 지운 습관의 물건을 버린다. 방 칸과 모은 물건에서 사라지고 받은 별은 그대로다.
// 지우지 않은 할 일의 물건이면 409 not-deleted다
export function discardItem(token: string, id: number): Promise<void> {
  return request('DELETE', apiPath`/me/items/${id}`, { token });
}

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
