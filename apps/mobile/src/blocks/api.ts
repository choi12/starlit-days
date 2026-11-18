// 차단 api(다른 회원 차단하기, 차단 목록 받기, 차단 풀기)를 부른다
import type { Avatar } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// 앱은 회원 번호를 모르므로 화면에 보인 자리로 회원을 가리킨다. slot은 내 건물 칸, guestbookEntryId는 방명록 글 번호,
// cheerId는 소식의 응원한 이웃(소식 응답의 id)이다
export type BlockTarget =
  { slot: number } | { guestbookEntryId: number } | { cheerId: number };

// 차단한 이웃. 모습·닉네임은 받는 때의 것이고 id는 차단 번호다. 차단한 때는 ISO 8601이다
export type BlockedMember = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  blockedAt: string;
};

// 이미 차단했어도 그대로 성공한다. 가리킨 자리에 그 회원이 없으면(이웃이 바뀜, 지운 글 등) 404다
export function blockMember(token: string, target: BlockTarget): Promise<void> {
  return request('POST', '/me/blocks', { token, body: target });
}

// 늦게 차단한 순이다
export function fetchBlocks(
  token: string,
): Promise<{ blocks: BlockedMember[] }> {
  return request('GET', '/me/blocks', { token });
}

// 이미 풀었으면 404다
export function unblockMember(token: string, id: number): Promise<void> {
  return request('DELETE', `/me/blocks/${id}`, { token });
}
