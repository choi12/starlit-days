// 「오늘」에서 할 일을 체크하면 화면 아래에 펫이 잠깐 나와 기뻐하며 한마디 하는 알림. 아래 화면을 누르는 것은 막지 않는다
import { pet, type PetKind } from '@starlit-days/pixel-art';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Frames } from '../room/frames';
import { colors } from '../ui/styles';
import { SpeechBubble, TAIL_OUT } from './speech-bubble';

// 알림이 떠 있는 시간(ms)
export const CHEER_MS = 2600;
// 나오자마자 뛰어올랐다가 내려서고, 한 번 더 뛰고 내려선다(마디 1→2→3→4, ms)
const HOP = [175, 175, 175];
// 펫 그림 칸 크기와 말풍선 칸 크기(dp)
const CELL = 3;
const UNIT = 3;
const BOX_PAD = 6;

export type CheerCue = { id: number; line: string };

type Props = {
  kind: PetKind;
  name: string;
  // 새 체크마다 id가 바뀌고, 그때부터 다시 CHEER_MS 동안 보인다
  cue: CheerCue | null;
  // 동작 줄이기를 켰으면 뛰지 않는다
  animate: boolean;
  // 화면 아래에서 띄우는 높이(떠 있는 탭 판과 ＋ 단추 위)
  bottom: number;
};

export function CheckCheer({ kind, name, cue, animate, bottom }: Props) {
  // 시간이 다 된 알림의 id와, 지금 알림의 뛰는 마디
  const [expired, setExpired] = useState(0);
  const [hop, setHop] = useState({ id: 0, part: 1 });
  const frames = useMemo(
    () => [
      // 웃을 때도 입은 펫마다 원래 입이다(벌린 입보다 귀엽다)
      pet(kind, { eyes: 'happy' }),
      pet(kind, { eyes: 'happy', lift: 1 }),
    ],
    [kind],
  );

  useEffect(() => {
    if (!cue) return;
    const timers = [setTimeout(() => setExpired(cue.id), CHEER_MS)];
    let at = 0;
    HOP.forEach((ms, n) => {
      at += ms;
      timers.push(setTimeout(() => setHop({ id: cue.id, part: n + 2 }), at));
    });
    return () => timers.forEach(clearTimeout);
  }, [cue]);

  if (!cue || cue.id === expired) return null;
  const part = hop.id === cue.id ? hop.part : 1;
  const lifted = animate && (part === 1 || part === 3);
  return (
    <View testID="check-cheer" style={[local.wrap, { bottom }]}>
      <View style={local.row}>
        <View style={local.petBox}>
          <Frames
            frames={frames}
            shown={lifted ? 1 : 0}
            cell={CELL}
            testID="check-cheer-pet"
          />
        </View>
        <SpeechBubble
          name={name}
          text={cue.line}
          unit={UNIT}
          tail="left"
          style={local.bubble}
        />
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
    pointerEvents: 'none',
  },
  // 넓은 화면에서도 「오늘」 목록과 같은 가운데 폭(640dp)에 맞추고, 펫 상자와 말풍선의 가운데 높이를 맞춘다
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 640,
    paddingHorizontal: 24,
  },
  // 도트 캐릭터는 밤 바탕이 아니라 중간 밝기 상자 위에 그린다
  petBox: {
    padding: BOX_PAD,
    borderRadius: 12,
    backgroundColor: colors.artBackdrop,
  },
  // 꼬리(왼쪽으로 TAIL_OUT칸)가 펫 상자와 한 칸 떨어져 보이게 띄운다
  bubble: {
    alignSelf: 'center',
    marginLeft: (TAIL_OUT + 1) * UNIT,
    flexShrink: 1,
  },
});
