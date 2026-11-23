// 「내 방」 상태 알약을 누르면 그 아래 왼쪽에 뜨는 보유 별·별빛 유리병 설명 말풍선. 말풍선 밖 어디를 눌러도 닫힌다
import { DAILY_STAR_CAP } from '@starlit-days/shared';
import { JAR_CAPACITY } from '@starlit-days/pixel-art';
import { Pressable, StyleSheet, View } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import {
  HelpBackdrop,
  TAIL_H,
  TipBold,
  TipBubble,
  TipText,
} from '../ui/tip-bubble';
import { JAR_ICON, STAR_ICON } from './room-hud';

// top은 상태 표시 아래 끝(말풍선 꼬리가 거기서 시작한다)
export function StatsHelp({
  top,
  onClose,
}: {
  top: number;
  onClose: () => void;
}) {
  return (
    <>
      {/* 화면 전체에 투명한 판을 먼저 깔아 말풍선 밖을 누르면 닫는다 */}
      <HelpBackdrop onPress={onClose} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="보유 별과 별빛 유리병 설명 닫기"
        onPress={onClose}
        style={[local.help, { top: top + TAIL_H }]}
      >
        <TipBubble tail="up" tailX={40}>
          {/* 알약과 같은 별·유리병 그림 옆에 그 뜻을 적는다 */}
          <View style={local.tipRow}>
            <View style={local.tipIcon}>
              <PixelArt grid={STAR_ICON} cell={3} />
            </View>
            <View style={local.tipBody}>
              <TipText>
                <TipBold>보유 별</TipBold>
              </TipText>
              <TipText>
                할 일을 <TipBold>그날</TipBold> 끝낼 때마다{' '}
                <TipBold>1개씩</TipBold>(하루 최대 {DAILY_STAR_CAP}개) 받고,
                아이템을 사면 <TipBold>줄어요</TipBold>. 별을 쓴 뒤 체크를
                취소하면 <TipBold>마이너스</TipBold>가 될 수 있어요.
              </TipText>
            </View>
          </View>
          <View style={local.tipRow}>
            <View style={local.tipIcon}>
              <PixelArt grid={JAR_ICON} cell={2} />
            </View>
            <View style={local.tipBody}>
              <TipText>
                <TipBold>별빛 유리병</TipBold>
              </TipText>
              <TipText>
                받은 별이 모두 쌓여서 아이템을 사도{' '}
                <TipBold>줄지 않아요</TipBold>. {`${JAR_CAPACITY}개`}가 모이면{' '}
                <TipBold>가득 찬 유리병</TipBold>이 되어 선반에 놓여요.
              </TipText>
            </View>
          </View>
        </TipBubble>
      </Pressable>
    </>
  );
}

const local = StyleSheet.create({
  // 오른쪽 「방명록」 버튼과 겹치지 않게 폭을 줄인다.
  // 줄마다 그림 옆 글 칸이 남는 폭을 받으므로 폭을 정해 둔다(정하지 않으면 Android는 글 칸을 0으로 줄인다)
  help: {
    position: 'absolute',
    left: 16,
    width: '72%',
    maxWidth: 320,
  },
  tipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  // 별(15dp)과 병(18dp) 그림을 같은 폭 칸 가운데에 둔다
  tipIcon: {
    width: 18,
    alignItems: 'center',
    paddingTop: 2,
  },
  tipBody: {
    flex: 1,
    gap: 2,
  },
});
