// 소식 api(받은 소식 목록 받기, 본 소식 시각 남기기)를 부른다
import type { News } from '@starlit-days/shared';
import { request } from '../auth/api';

export function fetchNews(token: string): Promise<News> {
  return request('GET', '/me/news', { token });
}

// 받은 목록의 latest를 그대로 보낸다. 목록을 받은 뒤 온 소식은 다음에 새 소식으로 남는다
export function markNewsSeen(token: string, latest: string): Promise<void> {
  return request('PUT', '/me/news/seen', { token, body: { latest } });
}
