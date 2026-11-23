// 할 일 노트의 한 줄. 도트 체크 칸, 할 일(반복이면 아래에 요일), 받은 별, 오른쪽에 키우는 물건. 끝낸 일은 줄을 긋는다
import {
  ROOM_ITEM_KINDS,
  ROOM_WALL,
  checkIcon,
  roomItem,
  spark,
  type Grid,
  type RoomItemKind,
} from '@starlit-days/pixel-art';
import type { TodoView } from '@starlit-days/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { PixelArt, fitCell } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { repeatLabel } from './dates';

const CHECK = checkIcon(colors.onAccent);
const STAR = spark(5);
// 할 일 카드 오른쪽에 키우는 물건의 다 자란 모습을 작게 둔다(상자 THUMB 안에 긴 쪽을 맞춘다)
const THUMB = 38;
const artSize = (grid: Grid) => Math.max(grid.length, grid[0].length);
const ITEM_ARTS = Object.fromEntries(
  ROOM_ITEM_KINDS.map((item) => [item, roomItem(item, 4)]),
) as Record<RoomItemKind, Grid>;

type Props = {
  todo: TodoView;
  // 앞으로 올 날은 그날이 되어야 체크한다
  canCheck: boolean;
  // 오늘이나 앞으로 올 날이면 그날 체크로 보상(별·물건 자라기)을 받는다
  rewarding: boolean;
  onToggle: () => void;
  onEdit: () => void;
};

export function TodoLine({
  todo,
  canCheck,
  rewarding,
  onToggle,
  onEdit,
}: Props) {
  return (
    <View style={local.line}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={todo.title}
        aria-checked={todo.done}
        aria-disabled={!canCheck}
        disabled={!canCheck}
        onPress={onToggle}
        style={local.checkTarget}
      >
        <View
          style={[
            local.box,
            todo.done && local.boxDone,
            !canCheck && styles.disabled,
          ]}
        >
          {todo.done && <PixelArt grid={CHECK} cell={2} />}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${todo.title} 고치기`}
        onPress={onEdit}
        style={local.lineText}
      >
        <Text style={[local.todoTitle, todo.done && local.done]}>
          {todo.title}
        </Text>
        {todo.weekdays && (
          <Text style={local.repeat}>{repeatLabel(todo.weekdays)}</Text>
        )}
      </Pressable>
      {/* 별을 받은 체크에는 받은 별을, 키우는 물건이 있으면 그 물건을 보상으로 보인다 */}
      {todo.star && (
        <View
          style={local.earned}
          accessible
          accessibilityLabel="보상으로 별 하나를 받았어요"
        >
          <PixelArt grid={STAR} cell={2} />
          <Text style={local.earnedText}>+1</Text>
        </View>
      )}
      {todo.item && (
        <View style={local.reward}>
          <View style={local.thumb} aria-hidden>
            <PixelArt
              grid={ITEM_ARTS[todo.item]}
              cell={fitCell(THUMB - 6, artSize(ITEM_ARTS[todo.item]), 2)}
            />
          </View>
          {/* 이름표는 그림보다 넓을 수 있어(「자랐어요」) 그림보다 넓은 띠 가운데에 둔다. 띠가 없으면 Android는 그림 폭에서 글자를 줄바꿈한다.
              그날 체크로만 자라서, 지난 날에는 끝내지 않았으면 「보상」을, 지난 날 체크면 「자랐어요」를 붙이지 않는다 */}
          {(todo.done ? todo.sameDay : rewarding) && (
            <View style={local.rewardTagBand}>
              <View style={local.rewardTag}>
                <Text style={local.rewardTagText}>
                  {todo.done ? '자랐어요' : '보상'}
                </Text>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  // 종이의 가는 줄 하나에 할 일 하나
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.ruled,
  },
  checkTarget: {
    width: 44,
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.paper,
  },
  boxDone: {
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  lineText: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
    minHeight: 54,
    paddingVertical: 8,
  },
  todoTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.ink,
  },
  done: {
    color: colors.inkMuted,
    fontWeight: '400',
    textDecorationLine: 'line-through',
  },
  repeat: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkMuted,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: ROOM_WALL,
    overflow: 'hidden',
  },
  // 끝낸 일의 받은 별
  earned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginRight: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.earned,
  },
  earnedText: {
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
  },
  // 키우는 물건 그림과 그 위에 겹친 작은 「보상」 이름표
  reward: {
    alignItems: 'center',
    paddingTop: 6,
  },
  rewardTagBand: {
    position: 'absolute',
    top: 0,
    left: -14,
    right: -14,
    alignItems: 'center',
  },
  rewardTag: {
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: colors.badge,
  },
  rewardTagText: {
    fontFamily: fonts.body,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    color: colors.text,
  },
});
