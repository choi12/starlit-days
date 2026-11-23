// 방명록 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { Avatar } from '@starlit-days/pixel-art';

// 글 한 줄. 쓴 사람의 모습·닉네임(읽는 때의 것)·방 열쇠(그 사람 방을 연다)와, 비밀글인지(secret), 보는 사람이 쓴 글인지(mine)다.
// 비밀글의 글(body)은 방 주인과 쓴 사람에게만 주고 다른 사람에게는 null이다. 쓴 때는 ISO 8601이다. 쓴 사람의 회원 번호는 주지 않는다
export type GuestbookEntryView = {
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
export type GuestbookPage = { entries: GuestbookEntryView[]; more: boolean };

// 이웃 방의 방명록 한 쪽과, 나와 방 주인이 친구인지(앱이 비밀글 체크를 보일지 정한다. 쓸 때 서버가 다시 본다)
export type NeighborGuestbookPage = GuestbookPage & { friend: boolean };
