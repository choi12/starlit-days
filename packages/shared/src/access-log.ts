// 관리자 접속기록의 수행업무 목록. api가 남기고 관리자 화면이 이름으로 보여 준다
export const ACCESS_ACTIONS = [
  'login',
  'logout',
  'enroll',
  'stats.view',
  'signups.list',
  'signups.search',
  'signups.unsubscribe',
  'signups.delete',
  'users.list',
  'users.view',
  'users.suspend',
  'users.unsuspend',
  'users.delete',
  'reports.list',
  'reports.view',
  'reports.close',
  'access-logs.view',
] as const;

export type AccessAction = (typeof ACCESS_ACTIONS)[number];

export const ACCESS_ACTION_LABELS: Record<AccessAction, string> = {
  login: '로그인',
  logout: '로그아웃',
  enroll: '패스키 등록',
  'stats.view': '채널 지표 보기',
  'signups.list': '명단 목록 보기',
  'signups.search': '주소로 찾기',
  'signups.unsubscribe': '소식 수신 끊기',
  'signups.delete': '신청 삭제',
  'users.list': '회원 목록 보기',
  'users.view': '회원 보기',
  'users.suspend': '회원 정지',
  'users.unsuspend': '정지 풀기',
  'users.delete': '계정 삭제',
  'reports.list': '신고 목록 보기',
  'reports.view': '신고 보기',
  'reports.close': '신고 처리',
  'access-logs.view': '접속기록 보기',
};
