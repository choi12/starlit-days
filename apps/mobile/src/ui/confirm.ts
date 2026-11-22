// 되돌릴 수 없는 일 앞에 띄우는 확인 창. 앱이 그리는 공통 창(ui/dialog.tsx)이라 세 플랫폼이 같다. 확인을 누르면 true, 취소하거나 닫으면 false
import { requestConfirm } from './dialog';

// subject는 무엇에 하는 일인지(습관 이름 같은 회원의 글)로, 설명과 나눠 따로 칸에 보인다
export function confirm(
  title: string,
  message: string,
  confirmText: string,
  subject?: string,
): Promise<boolean> {
  return requestConfirm(title, message, confirmText, subject);
}
