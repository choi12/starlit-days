// 펫 말풍선. 칸(unit) 크기로 모서리를 한 칸 깎은 도트 상자에 말을 도트 글꼴로 쓰고, 위 테두리에 말하는 이(펫 이름)의 이름표를 걸치고,
// 꼬리로 펫을 가리킨다. onPress가 있으면 누를 수 있는 말풍선이다(이름을 묻는 말풍선)
import { BUBBLE, bubbleTail } from '@starlit-days/pixel-art';
import { useEffect } from 'react';
import {
  AccessibilityInfo,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { useFitText } from './fit-text';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';

const TAILS = { down: bubbleTail('down'), left: bubbleTail('left') };
// 꼬리가 상자 밖으로 나오는 칸 수(나머지 두 줄은 테두리와 상자 안쪽에 겹친다)
export const TAIL_OUT = 2;
// 아래 꼬리 가운데가 상자 끝에서 떨어져야 하는 거리(칸). 깎인 모서리 1칸과 곧은 테두리 3칸을 남기고 꼬리(5칸)가 나온다
// (모서리에 바짝 붙이면 아래 테두리가 끊겨 모서리가 사라져 보였다)
export const TAIL_INSET = 6.5;
// 이름표 바탕색. 흰 글자와 대비 5.36:1
const NAME_COLOR = '#6a5fb5';
// 갈무리11은 12px용 도트 글꼴이다
const LINE = 16;

type Props = {
  name: string;
  text: string;
  // 도트 칸 하나의 크기(dp). 테두리 두께와 꼬리 칸 크기다
  unit: number;
  // 꼬리가 나오는 쪽. down은 아래 테두리, left는 왼쪽 테두리
  tail: 'down' | 'left';
  // 아래 꼬리 가운데의 자리(dp, 상자 왼쪽에서). 왼쪽 꼬리는 늘 상자 가운데 높이에서 나온다
  tailAt?: number;
  style?: ViewStyle;
  onLayout?: (event: LayoutChangeEvent) => void;
  // 누르면 할 일과, 화면 읽기 프로그램이 읽을 그 설명
  onPress?: () => void;
  accessibilityHint?: string;
  // 누를 수 있는 말풍선이면 글 아래에 작게 보이는 단추 이름(「변경하기」)
  actionLabel?: string;
  testID?: string;
};

// 모서리 한 칸을 깎은 도트 상자. 위아래 테두리 줄과 양옆 테두리 줄을 겹쳐 모서리를 비우고 안을 채운다
function PixelFrame({ u, fill }: { u: number; fill: string }) {
  return (
    <>
      <View style={[local.fill, { left: u, right: u }, local.ink]} />
      <View style={[local.fill, { top: u, bottom: u }, local.ink]} />
      <View
        style={[
          local.fill,
          { left: u, right: u, top: u, bottom: u, backgroundColor: fill },
        ]}
      />
    </>
  );
}

export function SpeechBubble({
  name,
  text,
  unit,
  tail,
  tailAt = 0,
  style,
  onLayout,
  onPress,
  accessibilityHint,
  actionLabel,
  testID = 'pet-bubble',
}: Props) {
  const u = PixelRatio.roundToNearestPixel(unit);
  const label = `${name}, ${text}`;
  // 말이 두 줄이 되면 줄바꿈을 직접 넣어 글자 상자가 가장 긴 줄 폭이 되게 한다(오른쪽이 비지 않는다)
  const fit = useFitText(text);
  // iOS는 aria-live가 없어 새 말을 화면 읽기 프로그램에 직접 알린다(Android·웹은 aria-live가 읽는다)
  useEffect(() => {
    if (Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(label);
  }, [label]);
  // 꼬리를 상자 밖으로 TAIL_OUT칸 나오게 한다(꼬리 폭·높이는 5칸, 두께는 4칸). 아래 꼬리는 첫 칸을 상자의 칸 줄에 맞춘다
  const tailStyle: ViewStyle =
    tail === 'down'
      ? { left: Math.round(tailAt / u - 2.5) * u, bottom: -TAIL_OUT * u }
      : { top: '50%', marginTop: -2.5 * u, left: -TAIL_OUT * u };
  // 이름표 높이. 상자 위 테두리 줄에 가운데가 걸치게 위로 올린다(상자는 이름표보다 좁아지지 않는다)
  const tagH = 2 * u + 2 + LINE;
  const content = (
    <>
      <PixelFrame u={u} fill={BUBBLE.fill} />
      <View style={[local.tail, tailStyle]}>
        <PixelArt grid={TAILS[tail]} cell={u} />
      </View>
      <View
        style={[
          local.tag,
          { marginTop: -(tagH / 2 + u / 2), marginHorizontal: u },
        ]}
      >
        <PixelFrame u={u} fill={NAME_COLOR} />
        <Text style={[local.text, local.tagText, { margin: u }]}>{name}</Text>
      </View>
      {/* 아래 여백은 한 칸 더 둔다 */}
      <View style={[local.words, { paddingBottom: 5 + u }]}>
        <Text style={local.text} {...fit.textProps}>
          {fit.shown}
        </Text>
        {actionLabel && (
          <View style={local.action}>
            <Text style={local.actionText}>{actionLabel}</Text>
          </View>
        )}
      </View>
    </>
  );
  const box = {
    testID,
    accessible: true,
    accessibilityLabel: label,
    'aria-live': 'polite' as const,
    onLayout,
    style: [local.box, { padding: u }, style],
  };
  return onPress ? (
    <Pressable
      {...box}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
    >
      {content}
    </Pressable>
  ) : (
    <View {...box}>{content}</View>
  );
}

const local = StyleSheet.create({
  box: {
    alignSelf: 'flex-start',
  },
  fill: {
    ...StyleSheet.absoluteFill,
  },
  ink: {
    backgroundColor: BUBBLE.ink,
  },
  tail: {
    position: 'absolute',
  },
  words: {
    paddingHorizontal: 8,
    paddingTop: 2,
  },
  text: {
    fontFamily: fonts.pixelSmall,
    fontSize: 12,
    lineHeight: LINE,
    color: BUBBLE.ink,
  },
  tag: {
    alignSelf: 'flex-start',
  },
  tagText: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    color: BUBBLE.fill,
  },
  // 말풍선 안 작은 단추 모양(말풍선 전체를 누르면 된다)
  action: {
    alignSelf: 'flex-end',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: colors.accent,
    borderBottomWidth: 2,
    borderBottomColor: colors.accentShadow,
  },
  actionText: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.onAccent,
  },
});
