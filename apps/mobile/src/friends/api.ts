// 친구 api(친구 목록과 받은·보낸 신청 받기, 본 시각 남기기, 받아 주기·거절·취소, 친구 끊기, 핸들로 찾기)를 부른다. 신청은 방 화면 자리로 보내서 neighbors/api.ts에 있다
import type { Friends, HandleMatch } from '@starlit-days/shared';
import { apiPath, request } from '../auth/api';

export function fetchFriends(token: string): Promise<Friends> {
  return request('GET', '/me/friends', { token });
}

// 받은 목록의 latest를 그대로 넘긴다
export function markFriendsSeen(token: string, latest: string): Promise<void> {
  return request('PUT', '/me/friends/seen', { token, body: { latest } });
}

// 나에게 보이는 받은 신청이 아니면 404, 내 친구나 상대 친구가 한도면 409다
export function acceptRequest(token: string, id: number): Promise<void> {
  return request('POST', apiPath`/me/friend-requests/${id}/accept`, { token });
}

// 상대에게는 알리지 않고 계속 「신청했어요」로 보인다
export function rejectRequest(token: string, id: number): Promise<void> {
  return request('POST', apiPath`/me/friend-requests/${id}/reject`, { token });
}

// 내가 보낸 신청을 거둔다
export function cancelRequest(token: string, id: number): Promise<void> {
  return request('DELETE', apiPath`/me/friend-requests/${id}`, { token });
}

// 서로의 친구 목록에서 빠진다. 상대에게는 알리지 않는다. 이미 친구가 아니면 404다
export function unfriend(token: string, roomKey: string): Promise<void> {
  return request('DELETE', apiPath`/me/friends/${roomKey}`, { token });
}

// normalizeHandle로 맞춘 핸들. 없거나, 내 핸들이거나, 서로 차단한 사이면 404다
export function findHandle(
  token: string,
  handle: string,
): Promise<HandleMatch> {
  return request('GET', apiPath`/handles/${handle}`, { token });
}
