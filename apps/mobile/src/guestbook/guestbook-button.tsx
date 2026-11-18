// 「내 방」·이웃 방 장면 위 둘째 줄 오른쪽의 「방명록」 버튼. 응원하기처럼 앞에 말풍선 아이콘을 붙이고, 새 글이 있으면 소식 버튼과 같은 빨간 점을 아이콘에 겹친다
import { guestbookIcon } from '@starlit-days/pixel-art';
import { HudButton, belowHudButton } from '../ui/hud-button';

const ICON = guestbookIcon();

// 이 버튼 아래에 띄우는 안내(오류 등)의 위쪽 자리. top은 버튼의 위쪽 자리다
export const belowGuestbookButton = belowHudButton;

type Props = {
  // 위 줄 바로 아래 자리(hudInset)
  top: number;
  onPress: () => void;
  // 본 적 없는 글이 있는지. 내 방명록 버튼만 넘긴다
  unseen?: boolean;
};

export function GuestbookButton({ top, onPress, unseen = false }: Props) {
  return (
    <HudButton
      top={top}
      icon={ICON}
      label="방명록"
      unseenLabel="방명록, 새 글 있음"
      onPress={onPress}
      unseen={unseen}
      dotTestID="guestbook-dot"
    />
  );
}
