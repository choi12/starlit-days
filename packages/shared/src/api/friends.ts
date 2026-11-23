// 친구 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { Avatar } from '@starlit-days/pixel-art';

// 방 화면에서 본 나와 방 주인 사이. sent는 내가 보낸 신청(상대가 거절했어도 sent다), received는 상대가 보내고 내가 거절하지 않은 신청이다
export type FriendRelation = 'none' | 'sent' | 'received' | 'friends';

// 친구 한 명. 모습·닉네임은 읽는 때의 것이고 lit은 그 친구의 오늘 창문 불빛이다. roomKey로 친구 방을 열고 친구를 끊는다.
// 회원 번호는 주지 않는다
export type Friend = {
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  lit: boolean;
};

// 받은·보낸 신청 하나. id는 신청 번호로, 받아 주기·거절·취소할 때 가리킨다. 신청한 때는 ISO 8601이다
export type FriendRequestView = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
  requestedAt: string;
};

// friends는 불 켜진 친구 먼저, 그다음 늦게 친구가 된 순이다. received·sent는 늦게 신청한 순이다.
// latest는 가장 늦은 친구 소식(받은 신청, 내 신청을 받아 준 친구)의 시각(ISO 8601, 없으면 null)이고,
// 앱이 친구 화면을 본 뒤 이 값으로 본 시각을 남긴다
export type Friends = {
  friends: Friend[];
  received: FriendRequestView[];
  sent: FriendRequestView[];
  latest: string | null;
};

// 핸들로 찾은 회원. 다른 회원에게 핸들은 보이지 않으므로 넣지 않는다. roomKey로 그 방을 열어 신청한다
export type HandleMatch = {
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
};

// 방 화면에서 보낸 친구 신청의 결과. 상대의 신청이 살아 있었으면 바로 friends다
export type FriendRequestResult = { status: 'sent' | 'friends' };
