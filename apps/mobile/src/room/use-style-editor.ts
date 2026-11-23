// 「내 방」의 「벽지·바닥」 창 상태. 창에서 고르는 중인 방(저장 전에는 이것을 그린다), 아이템 사기,
// 닫을 때 산 아이템만 저장하고 사지 않은 아이템은 꾸미기 전으로 되돌리기
import {
  DEFAULT_ROOM_STYLE,
  roomStylePrice,
  type RoomStyle,
  type RoomStylePart,
} from '@starlit-days/pixel-art';
import type { MyRoom } from '@starlit-days/shared';
import { useState } from 'react';
import { ApiError, isUnauthenticated } from '../auth/api';
import { errorMessage } from '../auth/messages';
import { showToast } from '../ui/dialog';
import { successHaptic } from '../ui/haptics';
import { useBuyRoomStyle, useSaveRoomStyle } from './queries';

const sameStyle = (a: RoomStyle, b: RoomStyle) =>
  a.wall === b.wall &&
  a.pattern === b.pattern &&
  a.floor === b.floor &&
  a.rug === b.rug &&
  a.curtain === b.curtain;

// onSaveError는 닫을 때 저장하지 못한 까닭을 화면에 알린다(창은 이미 닫혔다)
export function useStyleEditor(
  room: MyRoom | undefined,
  onSaveError: (message: string) => void,
) {
  const buyStyle = useBuyRoomStyle();
  const saveStyle = useSaveRoomStyle();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RoomStyle | null>(null);
  const [error, setError] = useState<string | null>(null);

  function start() {
    setDraft(room?.style ?? DEFAULT_ROOM_STYLE);
    setError(null);
    setOpen(true);
  }

  function change(next: RoomStyle) {
    setError(null);
    setDraft(next);
  }

  // 기본 아이템(값 0)은 늘 가진 것으로 본다
  function owns(part: RoomStylePart, name: string) {
    return (
      (roomStylePrice(part, name) ?? 0) === 0 ||
      !!room?.unlocks.some((u) => u.part === part && u.name === name)
    );
  }

  async function buy(part: RoomStylePart, name: string) {
    setError(null);
    try {
      await buyStyle.mutateAsync({ part, name });
      successHaptic();
    } catch (caught) {
      if (isUnauthenticated(caught)) return;
      setError(
        caught instanceof ApiError &&
          caught.status === 409 &&
          caught.code === 'not-enough-stars'
          ? '별이 모자라요.'
          : errorMessage(caught),
      );
    }
  }

  // 창을 닫으면 산 아이템만 저장한다. 저장하지 못하면 꾸미기 전 방으로 돌아가고 알린다
  async function close() {
    setOpen(false);
    if (!draft || !room) {
      setDraft(null);
      return;
    }
    const kept = Object.fromEntries(
      (Object.keys(draft) as RoomStylePart[]).map((part) => [
        part,
        owns(part, draft[part]) ? draft[part] : room.style[part],
      ]),
    ) as unknown as RoomStyle;
    const dropped = !sameStyle(kept, draft);
    if (sameStyle(kept, room.style)) {
      setDraft(null);
      if (dropped) showToast('사지 않은 아이템은 저장하지 않았어요.');
      return;
    }
    try {
      await saveStyle.mutateAsync(kept);
      showToast(
        dropped ? '사지 않은 아이템은 빼고 저장했어요.' : '방을 새로 꾸몄어요.',
      );
    } catch (caught) {
      if (!isUnauthenticated(caught)) onSaveError(errorMessage(caught));
    } finally {
      setDraft(null);
    }
  }

  return {
    open,
    // 창에서 고르는 중인 방. 창을 닫았으면 null이다
    draft,
    buying: buyStyle.isPending,
    error,
    owns,
    start,
    change,
    buy,
    close,
  };
}
