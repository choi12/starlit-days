// 방명록 api(이웃 방·내 방의 글 목록 받기, 내 방명록 본 시각 남기기, 이웃 방에 글 남기기, 글 지우기)를 부른다
import type { Avatar } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// 글 한 줄. 쓴 사람의 모습·닉네임(받는 때의 것)과 내가 쓴 글인지(mine)다. 쓴 때는 ISO 8601이다
export type GuestbookEntry = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  body: string;
  createdAt: string;
  mine: boolean;
};

// 늦게 쓴 글부터 50개씩이다. more가 true면 마지막 글 번호를 before로 넘겨 그 앞의 글을 받는다
export type GuestbookPage = { entries: GuestbookEntry[]; more: boolean };

const query = (before?: number) =>
  before === undefined ? '' : `?before=${before}`;

// slot은 건물의 이웃 칸 번호다. 그 칸 이웃이 바뀌었으면 404다
export function fetchGuestbook(
  token: string,
  slot: number,
  before?: number,
): Promise<GuestbookPage> {
  return request('GET', `/me/neighbors/${slot}/guestbook${query(before)}`, {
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
// 1분에 3개를 넘으면 429 too-fast, 24시간에 50개를 넘으면 429 daily-limit다
export function writeGuestbook(
  token: string,
  slot: number,
  body: string,
): Promise<GuestbookEntry> {
  return request('POST', `/me/neighbors/${slot}/guestbook`, {
    token,
    body: { body },
  });
}

// 내가 쓴 글이나 내 방에 온 글을 지운다. 지울 수 없으면(이미 지운 글 등) 404다
export function deleteGuestbookEntry(token: string, id: number): Promise<void> {
  return request('DELETE', `/guestbook-entries/${id}`, { token });
}
