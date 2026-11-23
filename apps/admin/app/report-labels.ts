// 신고 목록과 상세가 같이 쓰는 자리·처리 결과 이름
import type { ReportListRow, ReportSource } from '@starlit-days/shared';

export const SOURCE_LABELS: Record<ReportSource, string> = {
  room: '이웃 방 닉네임',
  guestbook: '방명록 글',
  cheer: '소식 응원 닉네임',
};

// 처리한 신고에서 지운 것. 아무것도 지우지 않았으면 「조치 없음」
export function outcomeLabel(row: ReportListRow): string {
  const done = [
    row.removedBody && '글 지움',
    row.removedNickname && '닉네임 지움',
  ].filter(Boolean);
  return done.length > 0 ? done.join(', ') : '조치 없음';
}

// 탈퇴해 빈 회원 번호
export function memberLabel(id: number | null): string {
  return id === null ? '탈퇴' : String(id);
}
