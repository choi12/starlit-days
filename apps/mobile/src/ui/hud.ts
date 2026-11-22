// 「내 방」·「이웃」 탭 장면 위에 얹는 상태 표시의 자리와 모양. 두 탭이 같은 높이를 써야 장면의 칸 크기가 같다
import { StyleSheet } from 'react-native';
import { colors, fonts } from './styles';

// 상태 표시는 안전 영역 아래 8dp에 44dp 높이로 두고, 장면은 그 아래 8dp부터 그림을 놓는다
export const HUD_TOP = 8;
export const HUD_HEIGHT = 44;
const HUD_GAP = 8;

// 안전 영역 위 여백이 safeTop(dp)일 때 장면 위쪽에서 상태 표시가 덮는 높이(dp)
export const hudInset = (safeTop: number) =>
  safeTop + HUD_TOP + HUD_HEIGHT + HUD_GAP;

export const hud = StyleSheet.create({
  // 넓은 웹 화면에서는 가운데 장면 밖을 밤 바탕으로 둔다
  screen: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  column: {
    overflow: 'hidden',
  },
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  // 장면 위 알약 버튼을 누르는 동안. 그림자 없이 납작한 알약이라 조금 짙어지고 작아져 눌린 것을 알린다
  pillPressed: {
    backgroundColor: colors.overlayPressed,
    transform: [{ scale: 0.95 }],
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: HUD_HEIGHT,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.overlay,
  },
  // 갈무리14는 15px용 도트 글꼴이다
  count: {
    fontFamily: fonts.pixel,
    fontSize: 15,
    lineHeight: 20,
    color: colors.cream,
  },
  notice: {
    position: 'absolute',
    left: 16,
    right: 16,
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: colors.overlay,
  },
});
