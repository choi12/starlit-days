// 「이웃」 탭 api(내 건물의 창문 불빛 받기, 이웃 바꾸기, 이웃 방 구경·응원)를 부른다
import type { Avatar, PlacedItem } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// 창문은 그 회원이 자기 오늘 날짜로 할 일을 하나라도 끝냈으면 켜진다
export type BuildingWindow = { lit: boolean };
// neighbors는 칸 번호 순서의 이웃 창문이고 null은 빈 방이다. 칸 수는 그림 패키지의 BUILDING_NEIGHBORS다
export type Building = {
  mine: BuildingWindow;
  neighbors: (BuildingWindow | null)[];
};

// 처음 보면 서버가 이웃을 고르고, 탈퇴했거나 오래 쉬는 이웃의 칸은 다른 이웃으로 바꿔 준다
export function fetchBuilding(token: string): Promise<Building> {
  return request('GET', '/me/neighbors', { token });
}

// 지금 이웃을 빼고 다시 고른 건물을 돌려준다
export function refreshNeighbors(token: string): Promise<Building> {
  return request('POST', '/me/neighbors/refresh', { token });
}

// 이웃 방. 주인의 모습·닉네임·유리병의 별 수·놓인 물건과, 오늘(방 주인의 하루) 내가 응원했는지다.
// 닉네임이 생기기 전에 건물에 들어온 이웃이 아직 짓지 않았으면 nickname은 null이다
export type NeighborRoom = {
  avatar: Avatar;
  nickname: string | null;
  stars: number;
  items: PlacedItem[];
  cheered: boolean;
};

// slot은 건물의 이웃 칸 번호다. 방을 받으면서 방 주인에게 보일 방문을 남긴다(같은 날 다시 와도 하나)
export function visitNeighbor(
  token: string,
  slot: number,
): Promise<NeighborRoom> {
  return request('POST', `/me/neighbors/${slot}/visits`, { token });
}

// 오늘 그 이웃을 응원한다. 이미 응원했어도 그대로 성공한다
export function cheerNeighbor(token: string, slot: number): Promise<void> {
  return request('PUT', `/me/neighbors/${slot}/cheer`, { token });
}
