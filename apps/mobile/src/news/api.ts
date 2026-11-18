// 소식 api(받은 소식 목록 받기, 본 소식 시각 남기기)를 부른다
import type { Avatar } from '@starlit-days/pixel-art';
import { request } from '../auth/api';

// 응원한 이웃. 닉네임은 받는 때의 것이고, 닉네임이 생기기 전에 응원하고 아직 짓지 않았으면 null이다.
// id는 그 응원 번호로 차단할 때 가리키고, roomKey로 그 이웃의 방을 연다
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

// today는 서버가 센 내 오늘(YYYY-MM-DD)이고, days는 최근 30일 가운데 방문이 있었던 날만 최근 날부터다.
// latest는 가장 늦은 방문·응원 시각(ISO 8601)이고 소식이 없으면 null이다. 방명록 글은 「방명록」 버튼의 점으로 따로 알려서 넣지 않는다
export type News = {
  today: string;
  days: NewsDay[];
  latest: string | null;
};

export function fetchNews(token: string): Promise<News> {
  return request('GET', '/me/news', { token });
}

// 받은 목록의 latest를 그대로 보낸다. 목록을 받은 뒤 온 소식은 다음에 새 소식으로 남는다
export function markNewsSeen(token: string, latest: string): Promise<void> {
  return request('PUT', '/me/news/seen', { token, body: { latest } });
}
