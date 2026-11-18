// 이웃 방 아래 가운데의 「○○의 방」 리본. 버튼(어두운 알약)과 다르게 보이게 양끝에 홈이 파인 분홍 리본에 닉네임을 크게 쓴다.
// 오른쪽에 그 사람의 「⋯」 메뉴 버튼을 붙여 둘을 한 덩어리로 가운데에 둔다
import { RIBBON_COLOR, RIBBON_H, ribbonEnd } from '@starlit-days/pixel-art';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';

const LEFT = ribbonEnd('left');
const RIGHT = ribbonEnd('right');
// 리본 칸 크기(dp). 끝 조각과 가운데 상자의 높이가 같아야 이어져 보인다
const CELL = 2;
// 리본 높이(dp). 옆에 붙이는 버튼도 이 높이로 맞춘다
export const RIBBON_HEIGHT = RIBBON_H * CELL;

type Props = {
  // 닉네임이 생기기 전에 들어온 이웃이 아직 짓지 않았으면 null이다
  nickname: string | null;
  // 화면 아래에서 리본까지
  bottom: number;
  // 리본 오른쪽에 붙이는 버튼(이웃 방의 「⋯」)
  children?: ReactNode;
};

export function NameRibbon({ nickname, bottom, children }: Props) {
  return (
    // 리본은 누를 수 없어 그 아래 장면(펫)이 눌리고, 옆 버튼만 눌린다
    <View style={[local.wrap, { bottom }]} pointerEvents="box-none">
      <View style={local.row} pointerEvents="box-none">
        <View style={local.ribbon} pointerEvents="none">
          <PixelArt grid={LEFT} cell={CELL} />
          <View style={local.body}>
            {/* 닉네임과 「의」를 붙여 쓰고 닉네임만 크게 한다 */}
            <Text style={local.line} numberOfLines={1}>
              <Text style={local.name}>{nickname ?? '이웃'}</Text>
              <Text style={local.suffix}>의 방</Text>
            </Text>
          </View>
          <PixelArt grid={RIGHT} cell={CELL} />
        </View>
        {children}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  // 320dp에서 8자 닉네임 리본(260dp)과 버튼(40dp)이 양옆 7dp를 두고 들어간다
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ribbon: {
    flexDirection: 'row',
  },
  body: {
    height: RIBBON_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 4,
    backgroundColor: RIBBON_COLOR,
  },
  // 갈무리11 24px은 글자(기준선 위 22부터 기준선까지)의 가운데가 글꼴 상자(기준선 위 24부터 아래 4까지)의 가운데보다 1dp 높다.
  // 줄 높이를 따로 두지 않고 위에 2를 더해 리본 위아래 여백을 같게 한다. 줄 상자도 닉네임 글꼴로 잡는다
  line: {
    paddingTop: 2,
    fontFamily: fonts.pixelSmall,
    fontSize: 24,
    includeFontPadding: false,
  },
  // 갈무리11은 12px용이라 그 2배로 쓴다. 8자도 320dp 화면에 들어간다
  name: {
    fontFamily: fonts.pixelSmall,
    fontSize: 24,
    color: colors.cream,
    // Android 글자 그림자(Paint.setShadowLayer)는 번짐이 0이면 지워져서 1로 둔다
    textShadowColor: '#b8245a',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 1,
  },
  // 갈무리14는 15px용이다
  suffix: {
    fontFamily: fonts.pixel,
    fontSize: 15,
    color: '#ffe0ea',
  },
});
