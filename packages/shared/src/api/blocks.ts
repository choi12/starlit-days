// 차단 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { Avatar } from '@starlit-days/pixel-art';

// 차단한 회원. 모습·닉네임은 읽는 때의 것이고 회원 번호는 주지 않는다. id는 차단 번호이고 차단한 때는 ISO 8601이다
export type BlockedMember = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  blockedAt: string;
};

// 늦게 차단한 순이다
export type BlockList = { blocks: BlockedMember[] };
