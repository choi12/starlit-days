// 하단 탭의 선 아이콘. 사이트 앱 화면 시안의 아이콘(apps/web/public/index.html의 i-list·i-sprout·i-window)을 그대로 그린다
import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type Props = { color: ColorValue; size: number };

const stroke = {
  fill: 'none',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

// 「오늘」: 체크한 할 일 목록
export function ListIcon({ color, size }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M9 6h11M9 12h11M9 18h11" stroke={color} {...stroke} />
      <Path
        d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11"
        stroke={color}
        {...stroke}
      />
      <Circle cx={5} cy={18} r={1.6} stroke={color} {...stroke} />
    </Svg>
  );
}

// 「내 방」: 새싹
export function SproutIcon({ color, size }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 21v-9" stroke={color} {...stroke} />
      <Path
        d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 10c0-4 3-6 7-6 0 4-3 6-7 6z"
        stroke={color}
        {...stroke}
      />
    </Svg>
  );
}

// 「이웃」: 창문
export function WindowIcon({ color, size }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect
        x={4}
        y={3}
        width={16}
        height={18}
        rx={2}
        stroke={color}
        {...stroke}
      />
      <Path d="M12 3v18M4 12h16" stroke={color} {...stroke} />
    </Svg>
  );
}
