// 「이웃」 탭의 건물 쿼리와 이웃 바꾸기, 이웃 방 구경 쿼리와 응원·친구 신청·신청 취소 뮤테이션
import type { MyBuilding, NeighborRoom } from '@starlit-days/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/auth-context';
import { useFriendNews } from '../friends/friend-news-context';
import * as api from './api';

export const neighborKeys = {
  building: ['building'] as const,
  visit: (room: api.RoomTarget) => ['visit', room] as const,
};

// 탭으로 올 때마다 받는다(그사이 이웃이 할 일을 끝냈으면 창문이 켜져 있다). 받을 때마다 본 적 없는 친구 소식을 하단 「친구」 탭 점에 알린다
export function useBuildingQuery(subscribed: boolean) {
  const { withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  return useQuery({
    queryKey: neighborKeys.building,
    queryFn: async () => {
      const building = await withSession(api.fetchBuilding);
      setFriendNews(building.friends);
      return building;
    },
    subscribed,
  });
}

// 지금 이웃을 빼고 다시 고른 건물로 바꾼다
export function useRefreshNeighbors() {
  const { withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => withSession(api.refreshNeighbors),
    onSuccess: (building) => {
      // 바꾸기 전에 받던 건물은 바꾸기 전 서버 상태라 늦게 오면 덮어쓴다
      void client.cancelQueries({ queryKey: neighborKeys.building });
      client.setQueryData<MyBuilding>(neighborKeys.building, building);
      setFriendNews(building.friends);
    },
  });
}

// 이웃 방을 받으면서 방 주인에게 보일 방문을 남긴다(서버가 같은 날의 방문을 하나로 센다). 화면을 열 때 한 번만 받고
// (돌아오거나 앱이 앞으로 와도 다시 받지 않는다), 화면을 닫으면 지워 다음에 열 때 다시 받는다
export function useVisitQuery(room: api.RoomTarget) {
  const { withSession } = useAuth();
  return useQuery({
    queryKey: neighborKeys.visit(room),
    queryFn: () => withSession((token) => api.visitNeighbor(token, room)),
    staleTime: Infinity,
    gcTime: 0,
  });
}

// 받아 둔 이웃 방의 한 칸을 고친다
function useSetVisit(room: api.RoomTarget) {
  const client = useQueryClient();
  return (change: Partial<NeighborRoom>) =>
    client.setQueryData<NeighborRoom>(
      neighborKeys.visit(room),
      (now) => now && { ...now, ...change },
    );
}

// 오늘 그 이웃을 응원한다. 이미 응원했어도 그대로 성공한다
export function useCheer(room: api.RoomTarget) {
  const { withSession } = useAuth();
  const setVisit = useSetVisit(room);
  return useMutation({
    mutationFn: () => withSession((token) => api.cheerNeighbor(token, room)),
    onSuccess: () => setVisit({ cheered: true }),
  });
}

// 친구 신청(상대도 신청했으면 바로 친구)과 보낸 신청 취소. 끝나면 방 주인과의 사이를 바로 고친다
export function useFriendRequest(room: api.RoomTarget) {
  const { withSession } = useAuth();
  const setVisit = useSetVisit(room);
  return useMutation({
    mutationFn: () => withSession((token) => api.requestFriend(token, room)),
    onSuccess: ({ status }) => setVisit({ friend: status }),
  });
}

export function useCancelFriendRequest(room: api.RoomTarget) {
  const { withSession } = useAuth();
  const setVisit = useSetVisit(room);
  return useMutation({
    mutationFn: () =>
      withSession((token) => api.cancelFriendRequest(token, room)),
    onSuccess: () => setVisit({ friend: 'none' }),
  });
}
