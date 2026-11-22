// 장면 위 둘째 줄 오른쪽의 아이콘·글자 버튼(「내 방」·이웃 방의 「방명록」). 새 소식이 있으면 소식 버튼과 같은 빨간 점을 아이콘에 겹친다
import { type Grid, newsDot } from '@starlit-days/pixel-art';
import { Pressable, StyleSheet, View } from 'react-native';
import { HUD_HEIGHT, hud } from './hud';
import { PixelArt } from './pixel-art';
import { Text } from './text';

const DOT = newsDot();
const GAP = 8;

// 이 버튼 아래에 띄우는 안내(오류 등)의 위쪽 자리. top은 버튼의 위쪽 자리다
export const belowHudButton = (top: number) => top + HUD_HEIGHT + GAP;

type Props = {
  // 위 줄 바로 아래 자리(hudInset)
  top: number;
  icon: Grid;
  label: string;
  // 본 적 없는 소식이 있을 때 화면 읽기 프로그램이 읽을 이름(「방명록, 새 글 있음」)
  unseenLabel: string;
  onPress: () => void;
  // 본 적 없는 소식이 있는지
  unseen?: boolean;
  // 빨간 점의 testID
  dotTestID: string;
};

export function HudButton({
  top,
  icon,
  label,
  unseenLabel,
  onPress,
  unseen = false,
  dotTestID,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unseen ? unseenLabel : label}
      onPress={onPress}
      style={({ pressed }) => [
        hud.pill,
        local.button,
        { top },
        pressed && hud.pillPressed,
      ]}
    >
      <View>
        <PixelArt grid={icon} cell={2} />
        {unseen && (
          <View testID={dotTestID} style={local.dot}>
            <PixelArt grid={DOT} cell={2} />
          </View>
        )}
      </View>
      <Text style={hud.count}>{label}</Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  button: { position: 'absolute', right: 16 },
  // 아이콘 오른쪽 위 모서리에 소식 버튼의 편지처럼 조금 겹친다
  dot: {
    position: 'absolute',
    top: -4,
    right: -4,
  },
});
