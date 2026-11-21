// 웹 휴대폰 틀이 쓰는 react-dom 함수의 타입. 앱은 react-dom을 웹 번들에만 쓰고 그 타입 패키지를 두지 않아 쓰는 것만 적는다
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';

  export function createPortal(
    children: ReactNode,
    container: Element | DocumentFragment,
    key?: string | null,
  ): ReactPortal;
}
