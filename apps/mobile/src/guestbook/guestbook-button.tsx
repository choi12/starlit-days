// 「내 방」·이웃 방 장면 위 둘째 줄 오른쪽의 「방명록」 버튼. 응원하기처럼 앞에 말풍선 아이콘을 붙인다
import { guestbookIcon } from '@starlit-days/pixel-art';
import { Pressable, StyleSheet } from 'react-native';
import { HUD_HEIGHT, hud } from '../ui/hud';
import { PixelArt } from '../ui/pixel-art';
import { Text } from '../ui/text';

const ICON = guestbookIcon();
const GAP = 8;

// 이 버튼 아래에 띄우는 안내(오류 등)의 위쪽 자리. top은 버튼의 위쪽 자리다
export const belowGuestbookButton = (top: number) => top + HUD_HEIGHT + GAP;

type Props = {
  // 위 줄 바로 아래 자리(hudInset)
  top: number;
  onPress: () => void;
};

export function GuestbookButton({ top, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[hud.pill, local.button, { top }]}
    >
      <PixelArt grid={ICON} cell={2} />
      <Text style={hud.count}>방명록</Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  button: { position: 'absolute', right: 16 },
});
