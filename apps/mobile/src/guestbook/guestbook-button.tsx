// 「내 방」·이웃 방 장면 위 둘째 줄 오른쪽의 「방명록」 버튼. 응원하기처럼 앞에 말풍선 아이콘을 붙이고, 새 글이 있으면 소식 버튼과 같은 빨간 점을 아이콘에 겹친다
import { guestbookIcon, newsDot } from '@starlit-days/pixel-art';
import { Pressable, StyleSheet, View } from 'react-native';
import { HUD_HEIGHT, hud } from '../ui/hud';
import { PixelArt } from '../ui/pixel-art';
import { Text } from '../ui/text';

const ICON = guestbookIcon();
const DOT = newsDot();
const GAP = 8;

// 이 버튼 아래에 띄우는 안내(오류 등)의 위쪽 자리. top은 버튼의 위쪽 자리다
export const belowGuestbookButton = (top: number) => top + HUD_HEIGHT + GAP;

type Props = {
  // 위 줄 바로 아래 자리(hudInset)
  top: number;
  onPress: () => void;
  // 본 적 없는 글이 있는지. 내 방명록 버튼만 넘긴다
  unseen?: boolean;
};

export function GuestbookButton({ top, onPress, unseen = false }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unseen ? '방명록, 새 글 있음' : '방명록'}
      onPress={onPress}
      style={[hud.pill, local.button, { top }]}
    >
      <View>
        <PixelArt grid={ICON} cell={2} />
        {unseen && (
          <View testID="guestbook-dot" style={local.dot}>
            <PixelArt grid={DOT} cell={2} />
          </View>
        )}
      </View>
      <Text style={hud.count}>방명록</Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  button: { position: 'absolute', right: 16 },
  // 말풍선(20×18dp) 오른쪽 위 모서리에 소식 버튼의 편지처럼 조금 겹친다
  dot: {
    position: 'absolute',
    top: -4,
    right: -4,
  },
});
