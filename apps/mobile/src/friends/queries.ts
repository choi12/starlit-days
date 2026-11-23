// 친구 목록(친구·받은 신청·보낸 신청) 쿼리와 본 시각 남기기·수락·거절·취소 뮤테이션, 핸들 찾기 쿼리
import type { Friends } from '@starlit-days/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import * as api from './api';
import { useFriendNews } from './friend-news-context';

export const friendKeys = {
  list: ['friends'] as const,
  handle: (handle: string) => ['handle', handle] as const,
};

// 화면이 보일 때마다 다시 받는다. 친구 방에서 차단하고 돌아오면 그 친구가 빠진다.
// 받을 때마다 하단 「친구」 탭 아이콘의 점을 지우고 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다
// (남기지 못하면 다음에 점이 한 번 더 뜰 뿐이라 알리지 않는다)
export function useFriendsQuery(subscribed: boolean) {
  const { withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  return useQuery({
    queryKey: friendKeys.list,
    queryFn: async () => {
      const friends = await withSession(api.fetchFriends);
      setFriendNews(false);
      const { latest } = friends;
      if (latest !== null)
        withSession((token) => api.markFriendsSeen(token, latest)).catch(
          () => {},
        );
      return friends;
    },
    subscribed,
  });
}

// 신청이 그사이 사라졌으면(상대가 취소, 다른 기기에서 처리) 404다. 처리한 것과 같다. 핸들 찾기에서는 찾지 못한 것이다
export const isGone = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

function useAnswer(
  send: (token: string, id: number) => Promise<void>,
  after: (id: number) => unknown,
) {
  const { withSession } = useAuth();
  return useMutation({
    mutationFn: (id: number) =>
      withSession((token) => send(token, id)).catch((caught: unknown) => {
        if (!isGone(caught)) throw caught;
      }),
    onSuccess: (_, id) => after(id),
  });
}

// 수락한 신청은 친구 목록으로 옮겨 가고 창문 불빛이 있어 다시 받는다. 다시 받을 때까지 뮤테이션이 끝나지 않는다
export function useAcceptRequest() {
  const client = useQueryClient();
  return useAnswer(api.acceptRequest, () =>
    client.invalidateQueries({ queryKey: friendKeys.list }),
  );
}

// 받은 목록에서 그 신청만 뺀다
function useDropRequest(list: 'received' | 'sent') {
  const client = useQueryClient();
  return (id: number) =>
    client.setQueryData<Friends>(
      friendKeys.list,
      (now) => now && { ...now, [list]: now[list].filter((r) => r.id !== id) },
    );
}

// 거절은 상대에게 알리지 않고, 되돌리려면 그 사람에게 신청하면 바로 친구가 된다
export function useRejectRequest() {
  return useAnswer(api.rejectRequest, useDropRequest('received'));
}

export function useCancelRequest() {
  return useAnswer(api.cancelRequest, useDropRequest('sent'));
}

// 서로의 친구 목록에서 빠진다. 상대에게는 알리지 않는다. 다른 기기에서 먼저 끊었으면(404) 끊은 것과 같다
export function useUnfriend() {
  const { withSession } = useAuth();
  return useMutation({
    mutationFn: (roomKey: string) =>
      withSession((token) => api.unfriend(token, roomKey)).catch(
        (caught: unknown) => {
          if (!isGone(caught)) throw caught;
        },
      ),
  });
}

// normalizeHandle로 맞춘 핸들의 회원 한 명. handle이 null이면 찾지 않는다. 없거나 나이거나 차단한 사이면 404다
export function useHandleQuery(handle: string | null, subscribed: boolean) {
  const { withSession } = useAuth();
  return useQuery({
    queryKey: friendKeys.handle(handle ?? ''),
    queryFn: () => withSession((token) => api.findHandle(token, handle!)),
    enabled: handle !== null,
    subscribed,
  });
}
