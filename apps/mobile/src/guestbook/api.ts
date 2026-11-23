// 방명록 api(이웃 방·내 방의 글 목록 받기, 내 방명록 본 시각 남기기, 이웃 방에 글 남기기, 글 지우기)를 부른다
import type {
  GuestbookEntryView,
  GuestbookPage,
  NeighborGuestbookPage,
} from '@starlit-days/shared';
import { apiPath, request } from '../auth/api';
import { type RoomTarget, roomPath } from '../neighbors/api';

const query = (before?: number) =>
  before === undefined ? '' : apiPath`?before=${before}`;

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
): Promise<GuestbookEntryView> {
  return request('POST', `${roomPath(room)}/guestbook`, {
    token,
    body: { body, secret },
  });
}

// 내가 쓴 글이나 내 방에 온 글을 지운다. 지울 수 없으면(이미 지운 글 등) 404다
export function deleteGuestbookEntry(token: string, id: number): Promise<void> {
  return request('DELETE', apiPath`/guestbook-entries/${id}`, { token });
}
