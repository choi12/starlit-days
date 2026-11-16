// 도트 그림(칸 배열)을 react-native-svg로 그리는 컴포넌트. 칸 하나가 기기 화소의 정수배가 되게 크기를 맞춘다
import { colorPaths, type Grid } from '@starlit-days/pixel-art';
import { useMemo } from 'react';
import { PixelRatio } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type Props = {
  grid: Grid;
  // 칸 하나의 크기(dp). 기기 화소에 맞춰 반올림한다
  cell: number;
};

// width 안에 cells칸이 들어가는 칸 크기(dp). 칸이 기기 화소의 정수배가 되게 내리고 max를 넘지 않는다
export function fitCell(width: number, cells: number, max: number): number {
  const ratio = PixelRatio.get();
  return Math.max(
    1 / ratio,
    Math.min(max, Math.floor((width * ratio) / cells) / ratio),
  );
}

// react-native-svg에는 shape-rendering이 없어서, 칸 경계가 화소 사이에 걸리면 색 사이가 흐려진다
export function PixelArt({ grid, cell }: Props) {
  const size = PixelRatio.roundToNearestPixel(cell);
  const shapes = useMemo(() => colorPaths(grid), [grid]);
  const w = grid[0].length,
    h = grid.length;
  return (
    <Svg width={w * size} height={h * size} viewBox={`0 0 ${w} ${h}`}>
      {shapes.map(({ fill, d }) => (
        <Path key={fill} fill={fill} d={d} />
      ))}
    </Svg>
  );
}
