// 「이웃」 탭 api(내 건물의 창문 불빛 받기, 이웃 바꾸기, 이웃 방 구경·응원·친구 신청)를 부른다
import type { Avatar, PlacedItem, RoomStyle } from '@starlit-days/pixel-art';
import { request } from '../auth/api';
import type { FriendRelation } from '../friends/api';

// 창문은 그 회원이 자기 오늘 날짜로 할 일을 하나라도 끝냈으면 켜진다
export type BuildingWindow = { lit: boolean };
// 이웃 창문에는 창문을 누르면 이름표에 보일 닉네임과 모습이 있다
export type NeighborWindow = BuildingWindow & {
  nickname: string | null;
  avatar: Avatar | null;
};
// neighbors는 칸 번호 순서의 이웃 창문이고 null은 빈 방이다. 칸 수는 그림 패키지의 BUILDING_NEIGHBORS다.
// friends는 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지다
export type Building = {
  mine: BuildingWindow;
  neighbors: (NeighborWindow | null)[];
  friends: boolean;
};

// 처음 보면 서버가 이웃을 고르고, 탈퇴했거나 오래 쉬는 이웃의 칸은 다른 이웃으로 바꿔 준다
export function fetchBuilding(token: string): Promise<Building> {
  return request('GET', '/me/neighbors', { token });
}

// 지금 이웃을 빼고 다시 고른 건물을 돌려준다
export function refreshNeighbors(token: string): Promise<Building> {
  return request('POST', '/me/neighbors/refresh', { token });
}

// 이웃 방. 주인의 모습·닉네임·유리병의 별 수·놓인 물건과, 오늘(방 주인의 하루) 내가 응원했는지, 나와 주인의 친구 사이다.
// 닉네임이 생기기 전에 건물에 들어온 이웃이 아직 짓지 않았으면 nickname은 null이다
export type NeighborRoom = {
  avatar: Avatar;
  nickname: string | null;
  stars: number;
  items: PlacedItem[];
  // 주인이 꾸민 방
  style: RoomStyle;
  cheered: boolean;
  friend: FriendRelation;
};

// 이웃 방을 가리키는 값. slot은 건물의 이웃 칸 번호, roomKey는 방명록 글·소식의 응원한 이웃에 담긴 그 회원의 방 열쇠다
export type RoomTarget = { slot: number } | { roomKey: string };

// 그 방 api 경로의 앞부분. 열쇠는 base64url 글자라 그대로 경로에 넣는다
export function roomPath(room: RoomTarget): string {
  return 'slot' in room
    ? `/me/neighbors/${room.slot}`
    : `/rooms/${room.roomKey}`;
}

// 방을 받으면서 방 주인에게 보일 방문을 남긴다(같은 날 다시 와도 하나)
export function visitNeighbor(
  token: string,
  room: RoomTarget,
): Promise<NeighborRoom> {
  return request('POST', `${roomPath(room)}/visits`, { token });
}

// 오늘 그 이웃을 응원한다. 이미 응원했어도 그대로 성공한다
export function cheerNeighbor(token: string, room: RoomTarget): Promise<void> {
  return request('PUT', `${roomPath(room)}/cheer`, { token });
}

// 방 주인에게 친구 신청을 보낸다. 상대도 나에게 신청했으면 바로 친구가 되어 friends다(방 화면의 「받아 주기」도 이 요청이다).
// 이미 신청했거나 친구여도 그대로 성공한다. 내 친구가 한도면 409 friend-limit, 바로 친구가 되는데 상대가 한도면 409 their-friend-limit,
// 24시간에 보낼 수 있는 신청을 넘으면 429 daily-limit다
export function requestFriend(
  token: string,
  room: RoomTarget,
): Promise<{ status: 'sent' | 'friends' }> {
  return request('PUT', `${roomPath(room)}/friend-request`, { token });
}

// 그 방 주인에게 보낸 친구 신청을 취소한다
export function cancelFriendRequest(
  token: string,
  room: RoomTarget,
): Promise<void> {
  return request('DELETE', `${roomPath(room)}/friend-request`, { token });
}
