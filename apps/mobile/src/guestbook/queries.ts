// 방명록 무한 쿼리(늦게 쓴 순 50개씩, 「더 보기」로 앞 글을 이어 받는다)와 글 남기기·지우기 뮤테이션.
// 내 방명록(room이 null)과 손님으로 본 이웃 방의 방명록이 따로 캐시된다
import type { GuestbookEntryView, GuestbookPage } from '@starlit-days/shared';
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiError } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import type { RoomTarget } from '../neighbors/api';
import * as api from './api';

// 이웃 방의 방명록에만 friend(손님과 방 주인이 친구인지)가 있다
type Page = GuestbookPage & { friend?: boolean };
type Pages = InfiniteData<Page, number | undefined>;

export const guestbookKeys = {
  all: ['guestbook'] as const,
  of: (room: RoomTarget | null) => ['guestbook', room ?? 'mine'] as const,
};

// 받은 첫 쪽에서 가장 늦게 쓴 글의 시각. 글 번호와 쓴 시각의 순서가 조금 어긋날 수 있어 첫 글이 아니라 가장 늦은 시각을 고른다
// (서버가 주는 ISO 8601 UTC 시각은 글자 순서가 시간 순서다)
const latestOf = (entries: GuestbookEntryView[]) =>
  entries.reduce<string | null>(
    (max, { createdAt }) => (max && max >= createdAt ? max : createdAt),
    null,
  );

// 내 방명록은 화면이 다시 보일 때마다 첫 쪽부터 다시 받는다(글쓴이의 방에서 그 이웃을 차단하고 돌아오면 그 글이 빠진다).
// 받은 첫 쪽에서 가장 늦게 쓴 글까지 본 것으로 남긴다(남기지 못하면 다음에 새 글 점이 한 번 더 뜰 뿐이라 알리지 않는다).
// 손님으로 본 방명록은 차단해도 글이 그대로라 열 때 한 번만 받고, 화면을 닫으면 지워 다음에 열 때 다시 받는다
export function useGuestbookQuery(
  room: RoomTarget | null,
  subscribed: boolean,
) {
  const { withSession } = useAuth();
  const guest = room !== null;
  return useInfiniteQuery({
    queryKey: guestbookKeys.of(room),
    queryFn: async ({ pageParam: before }): Promise<Page> => {
      if (room !== null)
        return withSession((token) => api.fetchGuestbook(token, room, before));
      const page = await withSession((token) =>
        api.fetchMyGuestbook(token, before),
      );
      // 「더 보기」로 받은 앞 글은 첫 쪽보다 이르다
      const seen = before === undefined ? latestOf(page.entries) : null;
      if (seen !== null)
        withSession((token) => api.markGuestbookSeen(token, seen)).catch(
          () => {},
        );
      return page;
    },
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) =>
      last.more ? last.entries.at(-1)?.id : undefined,
    // 손님 방명록은 다른 화면에 가도 구독을 끊지 않는다. 끊으면 gcTime 0이라 그사이 캐시가 지워져 돌아올 때 다시 받는다
    ...(guest
      ? { staleTime: Infinity, gcTime: 0, subscribed: true }
      : { subscribed }),
  });
}

// 받아 둔 쪽들을 고친다
function useSetPages(room: RoomTarget | null) {
  const client = useQueryClient();
  return (change: (pages: Page[]) => Page[]) =>
    client.setQueryData<Pages>(
      guestbookKeys.of(room),
      (data) => data && { ...data, pages: change(data.pages) },
    );
}

// 남긴 글을 첫 쪽 맨 위에 둔다. 그 사이 친구가 끊겼으면(409 not-friends) 비밀글 체크를 거둔다.
// 글은 손님만 남긴다(쓰는 판이 이웃 방의 방명록에만 있다)
export function useWriteGuestbook(room: RoomTarget | null) {
  const { withSession } = useAuth();
  const setPages = useSetPages(room);
  return useMutation({
    mutationFn: ({ body, secret }: { body: string; secret: boolean }) => {
      if (room === null) throw new Error('내 방명록에는 글을 남기지 않는다');
      return withSession((token) =>
        api.writeGuestbook(token, room, body, secret),
      );
    },
    onSuccess: (entry) =>
      setPages(([first, ...rest]) => [
        { ...first, entries: [entry, ...first.entries] },
        ...rest,
      ]),
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'not-friends')
        setPages(([first, ...rest]) => [{ ...first, friend: false }, ...rest]);
    },
  });
}

// 글을 지우고 목록에서 뺀다. 다른 기기에서나 방 주인이 먼저 지웠으면(404) 목록에서 빼기만 한다
export function useDeleteGuestbookEntry(room: RoomTarget | null) {
  const { withSession } = useAuth();
  const setPages = useSetPages(room);
  return useMutation({
    mutationFn: (id: number) =>
      withSession((token) => api.deleteGuestbookEntry(token, id)).catch(
        (caught: unknown) => {
          if (!(caught instanceof ApiError && caught.status === 404))
            throw caught;
        },
      ),
    onSuccess: (_, id) =>
      setPages((pages) =>
        pages.map((page) => ({
          ...page,
          entries: page.entries.filter((entry) => entry.id !== id),
        })),
      ),
  });
}
