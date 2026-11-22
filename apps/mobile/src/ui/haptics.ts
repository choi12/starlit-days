// 중요한 순간(할 일 체크, 별이 병에 쌓일 때, 응원, 펫 쓰다듬기)의 약한 햅틱. 기기 설정(무음·진동 끔)을 따른다. 웹은 haptics.web.ts(없음)
import * as Haptics from 'expo-haptics';

// 가볍게 톡
export function tapHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

// 해냈을 때(오늘 할 일을 다 끝냈을 때, 응원했을 때)
export function successHaptic() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
    () => {},
  );
}
