// 「이웃」 탭 api(내 건물의 창문 불빛 받기, 이웃 바꾸기)를 부른다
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
