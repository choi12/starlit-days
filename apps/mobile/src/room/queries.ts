// 내 방 쿼리(별·놓인 물건·꾸미기·새 소식 점)와 모은 물건 쿼리, 물건 놓기·버리기와 방 꾸미기 사기·저장 뮤테이션.
// 모은 물건은 「내 방」의 꾸미기 상태와 「모은 물건」 화면이 같은 캐시를 쓴다
import { roomStylePrice, type RoomStyle } from '@starlit-days/pixel-art';
import type { MyRoom, RoomUnlock } from '@starlit-days/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/auth-context';
import { useFriendNews } from '../friends/friend-news-context';
import * as api from './api';

// 'room'으로 무효화하면 방과 모은 물건을 같이 다시 받는다
export const roomKeys = {
  room: ['room'] as const,
  items: ['room', 'items'] as const,
};

// subscribed가 false면(다른 탭) 받지 않고, 다시 true가 되면 다시 받는다(할 일 탭에서 체크하고 오면 별이 늘어 있다)
export function useMyRoomQuery(subscribed: boolean) {
  const { me, reloadMe, withSession } = useAuth();
  const [, setFriendNews] = useFriendNews();
  return useQuery({
    queryKey: roomKeys.room,
    queryFn: async () => {
      // 앱을 켤 때 내 정보를 받지 못했으면 먼저 다시 받는다
      if (!me) await reloadMe();
      const room = await withSession(api.fetchRoom);
      // 받을 때마다 본 적 없는 친구 소식을 하단 「친구」 탭 점에 알린다
      setFriendNews(room.friends);
      return room;
    },
    // 별 떨어뜨리기(star-drop.ts)는 새로 받을 때마다 새 방 객체가 오는 것으로 탭에 돌아온 뒤 새로 받은 방을 알아본다.
    // 구조 공유를 켜면 내용이 같은 응답은 앞 객체를 그대로 돌려줘서 빈 병 안내를 다시 하지 않는다
    structuralSharing: false,
    subscribed,
  });
}

// 모은 물건(지운 할 일의 물건 포함). enabled가 false면 받지 않는다(꾸미기 상태가 아닐 때)
export function useCollectedItemsQuery(subscribed: boolean, enabled = true) {
  const { withSession } = useAuth();
  return useQuery({
    queryKey: roomKeys.items,
    queryFn: () => withSession(api.fetchItems),
    subscribed,
    enabled,
  });
}

// 놓거나 빼거나 버린 뒤 방과 모은 물건을 다시 받는다. 다시 받을 때까지 뮤테이션이 끝나지 않아 그동안 버튼을 막는다
function useItemChange<T>(save: (token: string, value: T) => Promise<void>) {
  const { withSession } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: T) => withSession((token) => save(token, value)),
    onSuccess: () => client.invalidateQueries({ queryKey: roomKeys.room }),
  });
}

// slot이 null이면 뺀다. 그 칸에 다른 물건이 있으면 서버가 맞바꾼다
export const usePlaceItem = () =>
  useItemChange((token, { id, slot }: { id: number; slot: number | null }) =>
    api.placeItem(token, id, slot),
  );

// 지운 습관의 물건을 버린다. 받은 별은 그대로다
export const useDiscardItem = () =>
  useItemChange((token, id: number) => api.discardItem(token, id));

// 꾸미기 아이템을 별로 산다. 사면 받아 둔 방의 산 아이템과 보유 별을 바로 고친다
export function useBuyRoomStyle() {
  const { withSession } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (unlock: RoomUnlock) =>
      withSession((token) => api.unlockRoomStyle(token, unlock)),
    onSuccess: (_, unlock) =>
      client.setQueryData<MyRoom>(
        roomKeys.room,
        (now) =>
          now && {
            ...now,
            unlocks: [...now.unlocks, unlock],
            balance:
              now.balance - (roomStylePrice(unlock.part, unlock.name) ?? 0),
          },
      ),
  });
}

// 고른 꾸미기를 저장하고 받아 둔 방에 바로 입힌다
export function useSaveRoomStyle() {
  const { withSession } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (style: RoomStyle) =>
      withSession((token) => api.saveRoomStyle(token, style)),
    onSuccess: (_, style) =>
      client.setQueryData<MyRoom>(
        roomKeys.room,
        (now) => now && { ...now, style },
      ),
  });
}
