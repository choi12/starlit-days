// 「이웃」 탭 api(내 건물의 창문 불빛 받기, 이웃 바꾸기, 이웃 방 구경·응원·친구 신청)를 부른다
import { BUILDING_NEIGHBORS } from '@starlit-days/pixel-art';
import {
  type FriendRequestResult,
  type MyBuilding,
  type NeighborRoom,
  ROOM_KEY_PATTERN,
} from '@starlit-days/shared';
import { apiPath, request } from '../auth/api';

// 처음 보면 서버가 이웃을 고르고, 탈퇴했거나 오래 쉬는 이웃의 칸은 다른 이웃으로 바꿔 준다
export function fetchBuilding(token: string): Promise<MyBuilding> {
  return request('GET', '/me/neighbors', { token });
}

// 지금 이웃을 빼고 다시 고른 건물을 돌려준다
export function refreshNeighbors(token: string): Promise<MyBuilding> {
  return request('POST', '/me/neighbors/refresh', { token });
}

// 이웃 방을 가리키는 값. slot은 건물의 이웃 칸 번호, roomKey는 방명록 글·소식의 응원한 이웃에 담긴 그 회원의 방 열쇠다
export type RoomTarget = { slot: number } | { roomKey: string };

// 깊은 주소(앱 링크, 웹 주소창)로 받은 칸 번호. 건물의 이웃 칸(0부터 BUILDING_NEIGHBORS - 1)이 아니면 null이라 화면이 요청을 보내지 않는다
export function slotRoom(value: unknown): RoomTarget | null {
  if (typeof value !== 'string' || !/^(0|[1-9]\d?)$/.test(value)) return null;
  const slot = Number(value);
  return slot < BUILDING_NEIGHBORS ? { slot } : null;
}

// 깊은 주소로 받은 방 열쇠. 형식이 틀리면 null이다. 「..」 같은 조각을 그대로 보내면 URL이 경로를 접어 다른 api를 부르게 된다
export function keyRoom(value: unknown): RoomTarget | null {
  return typeof value === 'string' && ROOM_KEY_PATTERN.test(value)
    ? { roomKey: value }
    : null;
}

// 그 방 api 경로의 앞부분
export function roomPath(room: RoomTarget): string {
  return 'slot' in room
    ? apiPath`/me/neighbors/${room.slot}`
    : apiPath`/rooms/${room.roomKey}`;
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
): Promise<FriendRequestResult> {
  return request('PUT', `${roomPath(room)}/friend-request`, { token });
}

// 그 방 주인에게 보낸 친구 신청을 취소한다
export function cancelFriendRequest(
  token: string,
  room: RoomTarget,
): Promise<void> {
  return request('DELETE', `${roomPath(room)}/friend-request`, { token });
}
