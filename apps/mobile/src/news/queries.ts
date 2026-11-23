// 소식(최근 30일 날마다 놀러 온 이웃 수, 응원한 이웃, 받은 방명록 글 수) 쿼리
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/auth-context';
import * as api from './api';

export const newsKeys = {
  list: ['news'] as const,
};

// 화면이 보일 때마다 다시 받는다(응원한 이웃의 방에서 그 이웃을 차단하고 돌아오면 그 이웃이 빠진다).
// 받을 때마다 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다(남기지 못하면 다음에 새 소식 점이 한 번 더 뜰 뿐이라 알리지 않는다)
export function useNewsQuery(subscribed: boolean) {
  const { withSession } = useAuth();
  return useQuery({
    queryKey: newsKeys.list,
    queryFn: async () => {
      const news = await withSession(api.fetchNews);
      const { latest } = news;
      if (latest !== null)
        withSession((token) => api.markNewsSeen(token, latest)).catch(() => {});
      return news;
    },
    subscribed,
  });
}
