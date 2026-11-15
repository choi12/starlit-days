// 장식 움직임을 기기의 「동작 줄이기」 설정에 맞춰 켜고 끄는 도구
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// react-native-web에는 네이티브 드라이버가 없어 JS로 돌린다
export const nativeDriver = Platform.OS !== 'web';

// 동작 줄이기를 켰으면 true. 설정을 읽기 전과 읽지 못했을 때도 움직이지 않는다
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (active) setReduce(value);
      },
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduce,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}
