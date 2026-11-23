// 「내 방」 위쪽 상태 표시줄. 평소에는 왼쪽에 보유 별·유리병 알약(누르면 설명), 오른쪽에 꾸미기·소식 버튼을,
// 꾸미기 상태에서는 「모은 물건」·「벽지·바닥」과 「완료」를 둔다
import {
  JAR_CAPACITY,
  buttonIcon,
  decorateIcon,
  letter,
  miniJar,
  newsDot,
  spark,
} from '@starlit-days/pixel-art';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTutorialTarget } from '../tutorial/tutorial-targets';
import { HelpDot } from '../ui/help-dot';
import { HUD_HEIGHT, hud } from '../ui/hud';
import { PixelArt } from '../ui/pixel-art';
import { colors } from '../ui/styles';
import { Text } from '../ui/text';
import { balanceLabel, shortCount } from './star-count';

export const STAR_ICON = spark(5);
export const JAR_ICON = miniJar();
const ICON_BOX = buttonIcon('box', colors.cream);
const ICON_ROLLER = buttonIcon('roller', colors.cream);
const ICON_DONE = buttonIcon('done', colors.cream);
const DECORATE_ICON = decorateIcon();
const LETTER_ICON = letter();
const NEWS_DOT = newsDot();

type Props = {
  // 화면 위에서 띄운 거리(안전 영역 포함)
  top: number;
  editing: boolean;
  // 별을 떨어뜨리기 전에는 몇 개인지 몰라 알약을 그리지 않는다
  stars: number | null;
  // 보유 별(꾸미기를 사는 데 쓴다. 마이너스일 수 있다), 지금 병에 든 별, 가득 찬 병 수
  balance: number;
  inJar: number;
  full: number;
  // 소식 화면에서 보지 않은 방문·응원이 있는지
  news: boolean;
  onStats: () => void;
  onDecorate: () => void;
  onNews: () => void;
  onItems: () => void;
  onStyle: () => void;
  onDone: () => void;
};

export function RoomHud({
  top,
  editing,
  stars,
  balance,
  inJar,
  full,
  news,
  onStats,
  onDecorate,
  onNews,
  onItems,
  onStyle,
  onDone,
}: Props) {
  // 튜토리얼이 가리키는 별 상자와 꾸미기 버튼
  const statsTarget = useTutorialTarget('stats');
  const decorateTarget = useTutorialTarget('decorate');
  const pill = ({ pressed }: { pressed: boolean }) => [
    hud.pill,
    pressed && hud.pillPressed,
  ];
  const square = ({ pressed }: { pressed: boolean }) => [
    hud.pill,
    local.square,
    pressed && hud.pillPressed,
  ];

  return (
    <View style={[hud.bar, { top }]}>
      {editing ? (
        <>
          <View style={local.buttons}>
            <Pressable
              accessibilityRole="button"
              onPress={onItems}
              style={pill}
            >
              <PixelArt grid={ICON_BOX} cell={2} />
              <Text style={hud.count}>모은 물건</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onStyle}
              style={pill}
            >
              <PixelArt grid={ICON_ROLLER} cell={2} />
              <Text style={hud.count}>벽지·바닥</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" onPress={onDone} style={pill}>
            <PixelArt grid={ICON_DONE} cell={2} />
            <Text style={hud.count}>완료</Text>
          </Pressable>
        </>
      ) : (
        <>
          {stars !== null ? (
            <Pressable
              ref={statsTarget}
              accessibilityRole="button"
              accessibilityLabel={`${balanceLabel(balance)}, 별빛 유리병 ${inJar}개 / ${JAR_CAPACITY}개, 가득 찬 유리병 ${full}개`}
              accessibilityHint="누르면 보유 별과 별빛 유리병 설명을 보여요"
              onPress={onStats}
              style={({ pressed }) => [
                hud.pill,
                local.stats,
                pressed && hud.pillPressed,
              ]}
            >
              {/* 별은 보유 별(꾸미기를 사면 준다), 병은 지금 병에 쌓인 별(진행)이다 */}
              <View style={local.statRow}>
                <PixelArt grid={STAR_ICON} cell={3} />
                <Text style={hud.count}>{shortCount(balance)}</Text>
              </View>
              <View style={local.statDivider} />
              <View style={local.statRow}>
                <PixelArt grid={JAR_ICON} cell={2} />
                <Text style={hud.count}>{`${inJar}/${JAR_CAPACITY}`}</Text>
              </View>
              <HelpDot />
            </Pressable>
          ) : (
            <View />
          )}
          <View style={local.buttons}>
            {/* 스탠드와 안락의자 아이콘만 둔 네모 버튼이다. 글자를 두면 좁은 화면(360dp)에서 보유 별이 세 자리일 때 상태 알약과 부딪혔다 */}
            <Pressable
              ref={decorateTarget}
              accessibilityRole="button"
              accessibilityLabel="방 꾸미기"
              onPress={onDecorate}
              style={square}
            >
              <PixelArt grid={DECORATE_ICON} cell={2} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={news ? '소식, 새 소식 있음' : '소식'}
              onPress={onNews}
              style={square}
            >
              <PixelArt grid={LETTER_ICON} cell={2} />
              {news && (
                <View testID="news-dot" style={local.dot}>
                  <PixelArt grid={NEWS_DOT} cell={2} />
                </View>
              )}
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
    gap: 8,
  },
  square: {
    width: HUD_HEIGHT,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  // 별 수와 가득 찬 병 수를 한 줄에 두고 사이에 얇은 선을 둔다
  stats: {
    gap: 10,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statDivider: {
    width: 1,
    height: 18,
    backgroundColor: colors.tabOff,
  },
  // 편지(26×20dp, 버튼 가운데) 오른쪽 위 모서리에 겹친다
  dot: {
    position: 'absolute',
    top: 6,
    right: 4,
  },
});
