// 장면을 그리는 화면(내 방·이웃 건물·이웃 방)이 잰 크기를 들고 있는 훅. 크기 0은 버린다
import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

export type ScreenSize = { width: number; height: number };

// 재기 전에는 null이다. 웹 스택은 위에 다른 화면이 열리면 아래 화면을 display: none으로 숨겨 크기 0을 알린다.
// 그 값을 받으면 숨은 동안 장면을 내렸다가 돌아올 때 한 프레임 빈 화면 뒤에 다시 그리고 장면 상태도 처음부터라(이웃 방 인사를 다시 한다),
// 마지막으로 잰 크기를 그대로 둔다. iOS·Android 스택은 덮인 화면의 크기를 바꾸지 않는다
export function useScreenSize(): [
  ScreenSize | null,
  (event: LayoutChangeEvent) => void,
] {
  const [size, setSize] = useState<ScreenSize | null>(null);
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (layout.width === 0 || layout.height === 0) return;
    setSize((now) =>
      now?.width === layout.width && now.height === layout.height
        ? now
        : { width: layout.width, height: layout.height },
    );
  };
  return [size, onLayout];
}
