// 방 선반의 가득 찬 병. 선반 자리보다 많으면 가장 바깥 자리에 「+N」 표를 둔다(이웃 방도 같이 쓴다)
import {
  SHELF_FULL_JARS,
  miniJar,
  type RoomLayout,
} from '@starlit-days/pixel-art';
import { StyleSheet, View } from 'react-native';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';
import type { Place } from './frames';

// 선반에 그릴 가득 찬 병 수와 「+N」 표에 담을 수. 선반 자리보다 많으면 가장 바깥 자리를 「+N」 표가 쓴다
export function shelfJars(full: number): { shown: number; more: number } {
  return full > SHELF_FULL_JARS
    ? { shown: SHELF_FULL_JARS - 1, more: full - (SHELF_FULL_JARS - 1) }
    : { shown: full, more: 0 };
}

const MINI = miniJar();

// 선반의 가장 바깥 병 자리에 다 못 놓은 가득 찬 병 수를 「+N」으로 보인다(수는 방 설명이 화면 읽기 프로그램에 읽힌다)
export function ShelfMore({
  more,
  layout,
  at,
  cell,
}: {
  more: number;
  layout: RoomLayout;
  at: Place;
  cell: number;
}) {
  if (!more) return null;
  return (
    <View
      testID="shelf-more"
      aria-hidden
      pointerEvents="none"
      style={[
        at(layout.fullJars[SHELF_FULL_JARS - 1]),
        local.more,
        { width: MINI[0].length * cell, height: MINI.length * cell },
      ]}
    >
      <View style={local.moreTag}>
        <Text style={local.moreText}>{`+${more}`}</Text>
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  // 「+N」 표는 병 자리 아래(선반 위)에 붙인다
  more: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  moreTag: {
    paddingHorizontal: 3,
    borderRadius: 4,
    backgroundColor: colors.cream,
  },
  moreText: {
    fontFamily: fonts.pixelSmall,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ink,
  },
});
