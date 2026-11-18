// 친구 api(친구 목록과 받은·보낸 신청 받기, 본 시각 남기기, 받아 주기·거절·취소, 친구 끊기, 핸들로 찾기)를 부른다. 신청은 방 화면 자리로 보내서 neighbors/api.ts에 있다
import type { Avatar } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// 방 화면에서 본 나와 방 주인 사이. sent는 내가 보낸 신청(상대가 거절했어도 sent다), received는 상대가 보내고 내가 거절하지 않은 신청이다
export type FriendRelation = 'none' | 'sent' | 'received' | 'friends';

// 친구 한 명. 모습·닉네임은 받는 때의 것이고 lit은 그 친구의 오늘 창문 불빛이다. roomKey로 친구 방을 열고 친구를 끊는다
export type Friend = {
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  lit: boolean;
};

// 받은·보낸 신청 하나. id는 신청 번호로 받아 주기·거절·취소할 때 가리키고, 신청한 때는 ISO 8601이다
export type FriendRequest = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  requestedAt: string;
};

// friends는 불 켜진 친구 먼저, 그다음 늦게 친구가 된 순이고 received·sent는 늦게 신청한 순이다.
// latest는 가장 늦은 친구 소식(받은 신청, 내 신청을 받아 준 친구)의 시각이라 본 시각으로 남긴다
export type Friends = {
  friends: Friend[];
  received: FriendRequest[];
  sent: FriendRequest[];
  latest: string | null;
};

export function fetchFriends(token: string): Promise<Friends> {
  return request('GET', '/me/friends', { token });
}

// 받은 목록의 latest를 그대로 넘긴다
export function markFriendsSeen(token: string, latest: string): Promise<void> {
  return request('PUT', '/me/friends/seen', { token, body: { latest } });
}

// 나에게 보이는 받은 신청이 아니면 404, 내 친구나 상대 친구가 한도면 409다
export function acceptRequest(token: string, id: number): Promise<void> {
  return request('POST', `/me/friend-requests/${id}/accept`, { token });
}

// 상대에게는 알리지 않고 계속 「신청했어요」로 보인다
export function rejectRequest(token: string, id: number): Promise<void> {
  return request('POST', `/me/friend-requests/${id}/reject`, { token });
}

// 내가 보낸 신청을 거둔다
export function cancelRequest(token: string, id: number): Promise<void> {
  return request('DELETE', `/me/friend-requests/${id}`, { token });
}

// 서로의 친구 목록에서 빠진다. 상대에게는 알리지 않는다. 이미 친구가 아니면 404다
export function unfriend(token: string, roomKey: string): Promise<void> {
  return request('DELETE', `/me/friends/${roomKey}`, { token });
}

// 핸들로 찾은 회원. roomKey로 그 방을 열어 신청한다
export type HandleMatch = {
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
};

// normalizeHandle로 맞춘 핸들. 없거나, 내 핸들이거나, 서로 차단한 사이면 404다
export function findHandle(
  token: string,
  handle: string,
): Promise<HandleMatch> {
  return request('GET', `/handles/${handle}`, { token });
}
