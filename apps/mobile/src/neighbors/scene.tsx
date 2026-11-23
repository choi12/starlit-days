// 「이웃」 탭 건물 장면. 배경(창문 불빛 포함)은 한 장으로 그리고 하늘의 반짝임만 그 위에 얹는다.
// 누를 곳을 주면 이웃이 사는 창문과 내 창문 위에 투명한 버튼을 얹는다
import {
  BUILDING_CORE_W,
  BUILDING_MIN_H,
  buildingBackground,
  buildingLayout,
  avatarPerson,
  type Avatar,
  type BuildingLayout,
  type Point,
} from '@starlit-days/pixel-art';
import { useMemo } from 'react';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { MAX_CELL } from '../room/scene';
import { TWINKLE_GAP, Twinkle } from '../room/twinkle';
import { PixelArt, fitCell } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { TAIL_H, TipBubble, TipText } from '../ui/tip-bubble';

export type BuildingFit = {
  // 칸 하나의 크기(dp, 기기 화소의 정수배)
  cell: number;
  layout: BuildingLayout;
  // 배경을 가운데에 맞추려고 왼쪽으로 민 거리(dp, 0 이하)
  left: number;
};

// width×height(dp) 화면에서 위쪽 inset(dp)을 상태 표시가 덮을 때의 칸 크기와 배치.
// 내 방(fitScene)과 같이 폭에 가운데 폭, 덮인 곳 아래에 꼭 필요한 높이가 들어가는 칸 크기 중 작은 쪽이다
export function fitBuilding(
  width: number,
  height: number,
  inset: number,
): BuildingFit {
  const cell = Math.min(
    fitCell(width, BUILDING_CORE_W, MAX_CELL),
    fitCell(height - inset, BUILDING_MIN_H, MAX_CELL),
  );
  const w = Math.ceil(width / cell);
  return {
    cell,
    layout: buildingLayout(
      w,
      Math.ceil(height / cell),
      Math.ceil(inset / cell),
    ),
    left: PixelRatio.roundToNearestPixel((width - w * cell) / 2),
  };
}

type Props = BuildingFit & {
  // 화면 읽기 프로그램이 읽을 건물 설명
  label: string;
  // 내 창문과 이웃 창문(칸 번호 순서)의 불빛. 켜짐 true, 꺼짐 false, 빈 방 null.
  // 배경을 다시 그리지 않게 같은 불빛이면 같은 배열을 준다
  mine: boolean;
  neighbors: readonly (boolean | null)[];
  // 하늘 반짝임. 동작 줄이기를 켰거나 화면이 가려졌으면 끈다
  animate: boolean;
  // 이웃 창문(빈 방 빼고)을 누르면 그 칸 번호로, 내 창문을 누르면 onMine을 부른다. 없으면 누를 수 없다
  onNeighbor?: (slot: number) => void;
  onMine?: () => void;
  // 누른 이웃 창문. 그 창문 위(위층이면 아래)에 닉네임 이름표와 「놀러 가기」를 띄운다
  selected?: {
    slot: number;
    nickname: string | null;
    avatar: Avatar | null;
    lit: boolean;
  } | null;
  onVisit?: (slot: number) => void;
};

export function BuildingScene({
  cell,
  layout,
  left,
  label,
  mine,
  neighbors,
  animate,
  onNeighbor,
  onMine,
  selected,
  onVisit,
}: Props) {
  const background = useMemo(
    () => buildingBackground(layout, mine, neighbors),
    [layout, mine, neighbors],
  );
  const at = ({ x, y }: Point): ViewStyle => ({
    position: 'absolute',
    left: left + x * cell,
    top: y * cell,
  });
  return (
    <View style={local.scene}>
      {/* Android는 배경을 텍스처로 한 번 그려 두고, 반짝임이 바뀔 때 배경의 칸들을 다시 그리지 않는다 */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        style={at({ x: 0, y: 0 })}
        renderToHardwareTextureAndroid
      >
        <PixelArt grid={background} cell={cell} />
      </View>
      {animate &&
        layout.twinkles.map((p, n) => (
          <Twinkle
            key={`${p.x}-${p.y}`}
            testID="building-twinkle"
            // 반짝임(3×3)의 가운데가 별 자리에 온다
            style={at({ x: p.x - 1, y: p.y - 1 })}
            cell={cell}
            first={500 + n * TWINKLE_GAP}
            period={layout.twinkles.length * TWINKLE_GAP}
          />
        ))}
      {onNeighbor &&
        layout.neighbors.map((window, slot) =>
          neighbors[slot] === null ? null : (
            <Pressable
              key={slot}
              testID={`building-neighbor-${slot}`}
              accessibilityRole="button"
              accessibilityLabel={`${slot + 1}번째 이웃 창문, ${neighbors[slot] ? '불 켜짐' : '불 꺼짐'}`}
              accessibilityHint="누르면 이름표를 보여요"
              onPress={() => onNeighbor(slot)}
              style={[
                at(window),
                { width: window.w * cell, height: window.h * cell },
              ]}
            />
          ),
        )}
      {onMine && (
        <Pressable
          testID="building-mine"
          accessibilityRole="button"
          accessibilityLabel="내 방으로 가기"
          onPress={onMine}
          style={[
            at(layout.mine),
            { width: layout.mine.w * cell, height: layout.mine.h * cell },
          ]}
        />
      )}
      {/* 이름표는 내 창문 버튼보다 뒤에 그려 위에 띄운다. 이름표가 내 창문에 걸쳐도 「놀러 가기」가 가려지지 않는다 */}
      {selected && onVisit && (
        <NameTag
          {...selected}
          window={layout.neighbors[selected.slot]}
          cell={cell}
          left={left}
          width={layout.w * cell}
          height={layout.h * cell}
          onVisit={() => onVisit(selected.slot)}
        />
      )}
    </View>
  );
}

// 이름표의 작은 얼굴: 사람 그림(24×32칸)에서 머리 쪽 22×22칸을 잘라 낸다
const avatarFace = (a: Avatar) =>
  avatarPerson(a)
    .slice(2, 24)
    .map((row) => row.slice(1, 23));
const FACE_CELL = fitCell(34, 22, 2);

// 이름표 폭과, 이름표를 창문 아래로 내리는 위쪽 자리(dp). 창문 위에 둘 자리가 이보다 적으면 아래에 둔다
const TAG_W = 196;
const TAG_ROOM = 150;

function NameTag({
  nickname,
  avatar,
  lit,
  window,
  cell,
  left,
  width,
  height,
  onVisit,
}: {
  nickname: string | null;
  avatar: Avatar | null;
  lit: boolean;
  window: Point & { w: number; h: number };
  cell: number;
  left: number;
  width: number;
  // 장면 높이(dp). 창문 위에 둘 때 아래에서 잰다
  height: number;
  onVisit: () => void;
}) {
  const centerX = left + (window.x + window.w / 2) * cell;
  const tagLeft = Math.min(Math.max(8, centerX - TAG_W / 2), width - TAG_W - 8);
  const top = window.y * cell;
  const below = top < TAG_ROOM;
  const name = nickname ?? '이웃';
  return (
    <View
      testID="building-name-tag"
      style={[
        local.tag,
        { left: tagLeft },
        below
          ? { top: top + window.h * cell + TAIL_H }
          : { bottom: height - top + TAIL_H },
      ]}
    >
      <TipBubble tail={below ? 'up' : 'down'} tailX={centerX - tagLeft}>
        {/* 닉네임 왼쪽에 이웃의 작은 모습을 두어 누구 방인지 알아보게 한다 */}
        <View style={local.tagTitle}>
          {avatar && (
            <View style={local.face} aria-hidden>
              <PixelArt grid={avatarFace(avatar)} cell={FACE_CELL} />
            </View>
          )}
          <Text style={local.tagName} numberOfLines={1}>
            {name}
            <Text style={local.tagSuffix}>의 방</Text>
          </Text>
        </View>
        {/* 이름표 폭이 정해져 있어 꺼진 문구는 두 줄이 된다. Android는 한글을 글자 단위로 끊어 「없어/요」가 되므로 낱말 사이에서 직접 줄을 바꾼다 */}
        <TipText>
          {lit
            ? '오늘 끝낸 할 일이 있어요.'
            : '아직 오늘 끝낸 할 일이\n없어요.'}
        </TipText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}의 방에 놀러 가기`}
          onPress={onVisit}
          style={({ pressed }) => [
            styles.smallButton,
            local.visit,
            pressed && styles.smallPressed,
          ]}
        >
          <Text style={[styles.smallButtonText, local.visitText]}>
            놀러 가기
          </Text>
        </Pressable>
      </TipBubble>
    </View>
  );
}

const local = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  tag: {
    position: 'absolute',
    width: TAG_W,
  },
  tagTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // 작은 모습은 다른 화면처럼 중간 밝기 상자 위에 그린다
  face: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.artBackdrop,
  },
  tagName: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  tagSuffix: {
    fontWeight: '400',
    color: colors.inkMuted,
  },
  visit: {
    alignSelf: 'flex-end',
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentShadow,
  },
  visitText: {
    color: colors.onAccent,
  },
});
