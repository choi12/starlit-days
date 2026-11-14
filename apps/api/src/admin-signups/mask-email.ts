// 명단 목록에 보일 이메일을 가린다. 목록은 신청이 들어오는지 보는 용도라 주소 전체가 필요 없다(안전성 확보조치 기준 제12조)

const HIDDEN = '•••';

// 앞의 두 글자(두 글자 이하면 하나, 한 글자면 0)만 남기고 길이를 짐작할 수 없게 늘 같은 표시로 가린다. 도메인은 그대로 둔다
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const shown = local.length >= 3 ? 2 : Math.max(local.length - 1, 0);
  return `${local.slice(0, shown)}${HIDDEN}${email.slice(at)}`;
}
