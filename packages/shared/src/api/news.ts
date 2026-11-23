// 소식 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { Avatar } from '@starlit-days/pixel-art';

// 응원한 이웃. 닉네임은 읽는 때의 것이고, 닉네임이 생기기 전에 응원하고 아직 짓지 않았으면 null이다.
// id는 그 응원이 담긴 방문 줄 번호로, 차단할 때 회원 번호 대신 가리킨다. roomKey로 그 이웃의 방을 연다
export type Cheerer = {
  id: number;
  avatar: Avatar;
  nickname: string | null;
  roomKey: string;
};

// 하루의 소식. visitors는 그날 놀러 온 이웃 수(응원·방명록을 남긴 이웃 포함), guestbook은 그날 받은 방명록 글 수(지운 글 빼고),
// cheers는 응원한 이웃(늦게 응원한 순)이다
export type NewsDay = {
  day: string;
  visitors: number;
  guestbook: number;
  cheers: Cheerer[];
};

// today는 방 주인의 오늘(YYYY-MM-DD), days는 최근 30일 가운데 방문이 있었던 날만 최근 날부터다.
// 방 주인과 어느 쪽이든 차단한 회원의 방문·응원·글은 빠진다.
// latest는 가장 늦은 방문·응원 시각(ISO 8601, 소식이 없으면 null)이고, 앱이 소식을 본 뒤 이 값으로 본 시각을 남긴다.
// 새 방명록 글은 「방명록」 버튼의 점으로 따로 알려서 넣지 않는다
export type News = {
  today: string;
  days: NewsDay[];
  latest: string | null;
};
