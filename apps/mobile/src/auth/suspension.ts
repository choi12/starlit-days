// 정지 화면·다시 가입 막기 안내·설정의 체험판 안내가 쓰는 때 표시와 문구. 때는 기기 시간대로 보인다
import { CONTACT_EMAIL } from '../config';

// 「12월 18일 오후 5시 38분」(정각이면 분을 뺀다). 올해가 아니면 앞에 해를 붙인다
export function momentLabel(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const year =
    at.getFullYear() === now.getFullYear() ? '' : `${at.getFullYear()}년 `;
  const hours = at.getHours();
  const minutes = at.getMinutes();
  return (
    `${year}${at.getMonth() + 1}월 ${at.getDate()}일 ` +
    `${hours < 12 ? '오전' : '오후'} ${hours % 12 || 12}시` +
    (minutes ? ` ${minutes}분` : '')
  );
}

// 지운 계정으로 로그인했을 때 로그인 화면에 보일 안내. until을 모르면(가입 요청이 막힌 드문 경우) 날을 빼고 말한다
export function signupBlockedNotice(until: string | null): string {
  const when = until
    ? `${momentLabel(until)}부터 다시 가입할 수 있어요.`
    : '아직 다시 가입할 수 없어요.';
  return `이 구글 계정은 ${when} 궁금한 점은 메일(${CONTACT_EMAIL})로 보내 주세요.`;
}
