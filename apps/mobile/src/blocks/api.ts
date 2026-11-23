// 다른 회원의 차단 api(차단하기, 차단 목록 받기, 차단 풀기)와 신고 api를 부른다
import type { BlockList, ReportReason } from '@starlit-days/shared';
import { apiPath, request } from '../auth/api';

// 앱은 회원 번호를 모르므로 화면에 보인 자리로 회원을 가리킨다(차단과 신고가 같이 쓴다). slot은 내 건물 칸, roomKey는 열쇠로 연 이웃 방의 주인,
// guestbookEntryId는 방명록 글 번호, cheerId는 소식의 응원한 이웃(소식 응답의 id)이다
export type BlockTarget =
  | { slot: number }
  | { roomKey: string }
  | { guestbookEntryId: number }
  | { cheerId: number };

// 이미 차단했어도 그대로 성공한다. 가리킨 자리에 그 회원이 없으면(이웃이 바뀜, 지운 글 등) 404다
export function blockMember(token: string, target: BlockTarget): Promise<void> {
  return request('POST', '/me/blocks', { token, body: target });
}

// 늦게 차단한 순이다
export function fetchBlocks(token: string): Promise<BlockList> {
  return request('GET', '/me/blocks', { token });
}

// 이미 풀었으면 404다
export function unblockMember(token: string, id: number): Promise<void> {
  return request('DELETE', apiPath`/me/blocks/${id}`, { token });
}

// 방명록 글을 가리키면 그 글을, 아니면 그 회원의 닉네임을 신고한다. 처리 전인 같은 대상을 다시 신고해도 그대로 성공하고,
// 24시간에 보낼 수 있는 신고를 넘으면 429, 가리킨 자리에 그 회원이 없으면 404다
export function reportMember(
  token: string,
  target: BlockTarget,
  reason: ReportReason,
): Promise<void> {
  return request('POST', '/me/reports', {
    token,
    body: { ...target, reason },
  });
}
