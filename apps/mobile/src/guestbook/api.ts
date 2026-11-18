// 방명록 api(이웃 방·내 방의 글 목록 받기, 내 방명록 본 시각 남기기, 이웃 방에 글 남기기, 글 지우기)를 부른다
import type { Avatar } from '@starlit-days/pixel-art';
import { request } from '../auth/api';
import { type RoomTarget, roomPath } from '../neighbors/api';

// 글 한 줄. 쓴 사람의 모습·닉네임(받는 때의 것)·방 열쇠(그 사람 방을 연다)와 친구가 남긴 비밀글인지(secret), 내가 쓴 글인지(mine)다.
// 비밀글의 글(body)은 방 주인과 쓴 사람만 받고 다른 사람에게는 null이다. 쓴 때는 ISO 8601이다
export type GuestbookEntry = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  body: string | null;
  secret: boolean;
  createdAt: string;
  mine: boolean;
};

// 늦게 쓴 글부터 50개씩이다. more가 true면 마지막 글 번호를 before로 넘겨 그 앞의 글을 받는다
export type GuestbookPage = { entries: GuestbookEntry[]; more: boolean };

// 이웃 방의 방명록에는 나와 방 주인이 친구인지(friend, 비밀글을 남길 수 있는지)가 있다
export type NeighborGuestbookPage = GuestbookPage & { friend: boolean };

const query = (before?: number) =>
  before === undefined ? '' : `?before=${before}`;

// 그 칸 이웃이 바뀌었거나, 열쇠의 이웃이 탈퇴했거나 어느 쪽이든 차단했으면 404다
export function fetchGuestbook(
  token: string,
  room: RoomTarget,
  before?: number,
): Promise<NeighborGuestbookPage> {
  return request('GET', `${roomPath(room)}/guestbook${query(before)}`, {
    token,
  });
}

export function fetchMyGuestbook(
  token: string,
  before?: number,
): Promise<GuestbookPage> {
  return request('GET', `/me/guestbook${query(before)}`, { token });
}

// 받은 내 방명록 첫 쪽에서 가장 늦게 쓴 글의 createdAt을 보낸다. 목록을 받은 뒤 온 글은 다음에 새 글로 남는다
export function markGuestbookSeen(
  token: string,
  latest: string,
): Promise<void> {
  return request('PUT', '/me/guestbook/seen', { token, body: { latest } });
}

// 남긴 글을 돌려준다. 욕설이면 400 banned-word, 지금 판의 이용 규칙에 동의하지 않았으면 409 rules-required,
// 친구가 아닌 방에 비밀글을 남기면 409 not-friends, 1분에 3개를 넘으면 429 too-fast, 24시간에 50개를 넘으면 429 daily-limit다
export function writeGuestbook(
  token: string,
  room: RoomTarget,
  body: string,
  secret: boolean,
): Promise<GuestbookEntry> {
  return request('POST', `${roomPath(room)}/guestbook`, {
    token,
    body: { body, secret },
  });
}

// 내가 쓴 글이나 내 방에 온 글을 지운다. 지울 수 없으면(이미 지운 글 등) 404다
export function deleteGuestbookEntry(token: string, id: number): Promise<void> {
  return request('DELETE', `/guestbook-entries/${id}`, { token });
}
