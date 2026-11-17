// 「이웃」 탭 건물 장면. 배경(창문 불빛 포함)은 한 장으로 그리고 하늘의 반짝임만 그 위에 얹는다.
// 누를 곳을 주면 이웃이 사는 창문과 내 창문 위에 투명한 버튼을 얹는다
import {
  BUILDING_CORE_W,
  BUILDING_MIN_H,
  buildingBackground,
  buildingLayout,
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
import { MAX_CELL, TWINKLE_GAP, Twinkle } from '../room/scene';
import { PixelArt, fitCell } from '../ui/pixel-art';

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
              accessibilityLabel={`${slot + 1}번째 이웃 방 구경하기, ${neighbors[slot] ? '불 켜짐' : '불 꺼짐'}`}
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
    </View>
  );
}

const local = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
