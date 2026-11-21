// 앱 틀(frame.tsx·frame.web.tsx)과 겹쳐 뜨는 자리(overlay.tsx·overlay.web.tsx)가 같이 쓰는 값. 플랫폼 파일끼리 같이 쓰려고 따로 둔다
import { createContext, type ReactNode, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

export type Rect = { x: number; y: number; width: number; height: number };

// 틀이 앱을 그리는 크기. 틀이 없으면(휴대폰) null이라 창 크기를 쓴다
export const FrameSizeContext = createContext<{
  width: number;
  height: number;
} | null>(null);

// 앱 휴대폰 비율 상자의 창 안 위치. 고르기 창(RN Modal)을 상자 안에 맞춘다. 상자가 없으면 null
export const OverlayRectContext = createContext<Rect | null>(null);

// 웹 휴대폰 틀의 겹침 층 요소. 고르기 창을 브라우저 전체가 아니라 틀 안에 그린다. 틀이 없으면 null
export const OverlayHostContext = createContext<HTMLElement | null>(null);

export type OverlayProps = {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
};

// 화면을 그릴 크기. 창 크기로 칸·줄 폭을 정하는 화면은 useWindowDimensions 대신 이것을 쓴다
export function useFrameDimensions() {
  const window = useWindowDimensions();
  const size = useContext(FrameSizeContext);
  return size ? { ...window, ...size } : window;
}
