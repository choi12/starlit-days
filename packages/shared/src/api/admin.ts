// 관리자 화면 api의 응답 모양. api가 돌려주고 관리자 화면이 받는다
import type { ChannelKey } from '../channels.ts';
import type { ReportReason } from '../rules.ts';
import type { Goal } from '../signup.ts';

// 로그인한 관리자와, 서버가 신청을 예시 주소로만 받는 시연 모드인지
export type AdminMe = { name: string; demo: boolean };

export type ChannelRow = {
  channel: ChannelKey;
  sessions: number;
  signups: number;
};

export type OtherSourceRow = {
  source: string;
  sessions: number;
  signups: number;
};

// 기간의 채널별 지표. 관리자 화면은 siteOrigin으로 채널별 배포 링크를 만든다
export type ChannelStats = {
  siteOrigin: string;
  // 모든 채널을 정해진 순서로 담는다. 숫자가 없는 채널은 0이다
  channels: ChannelRow[];
  // 「기타」로 묶인 원래 값. 방문은 누구나 보낼 수 있어 값이 많을 수 있으므로 많은 순으로 앞의 것만 담는다
  otherSources: OtherSourceRow[];
  otherSourceCount: number;
};

// 목록 한 쪽. total은 전체 줄 수, page는 1부터 센다
export type Page<T> = {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
};

// 명단 목록 한 줄. 신청이 들어오는지 보는 데 필요한 것만 담고 주소는 서버가 가려서 준다
export type SignupListRow = {
  id: number;
  maskedEmail: string;
  createdAt: string;
  utmSource: string | null;
  consentVersion: string;
  newsletterOptIn: boolean;
};

// 찾은 한 건. 정보주체의 열람 요구에 답할 수 있게 저장한 값을 모두 담는다
export type SignupDetail = {
  id: number;
  email: string;
  goal: Goal | null;
  newsletterOptIn: boolean;
  newsletterConsentAt: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  consentVersion: string;
  createdAt: string;
};

// 주소로 찾은 결과. 없으면 signup이 null이다
export type SignupSearchResponse = { signup: SignupDetail | null };

// 소식 수신을 끊은 뒤의 한 건
export type SignupResponse = { signup: SignupDetail };

export type AccessLogRow = {
  id: string;
  createdAt: string;
  adminName: string;
  ip: string;
  action: string;
  detail: string | null;
  signupIds: number[];
  userIds: number[];
};

// 회원이 로그인한 방법. 애플 로그인은 iOS 출시 준비 때 더한다
export type IdentityProvider = 'google';

// 회원 목록 한 줄. 구글 계정 번호(sub)는 관리자가 쓸 데가 없어 넣지 않는다.
// nickname은 아직 짓지 않았으면, rulesVersion(가장 최근에 동의한 이용 규칙 판)은 아직 동의하지 않았으면,
// suspendedUntil은 정지 중이 아니면 null이다
export type UserListRow = {
  id: number;
  nickname: string | null;
  createdAt: string;
  lastLoginAt: string;
  providers: IdentityProvider[];
  rulesVersion: string | null;
  suspendedUntil: string | null;
};

// 정지 기록 한 줄. liftedAt은 관리자가 일찍 풀지 않았으면 null이다
export type SuspensionRow = {
  id: number;
  reason: ReportReason;
  startsAt: string;
  endsAt: string;
  createdBy: string;
  liftedAt: string | null;
  liftedBy: string | null;
};

// 회원 한 명. suspensions는 늦게 정지한 순 전부이고, reports는 이 회원이 신고당한 수와 그 가운데 처리할 것이다
export type UserDetail = UserListRow & {
  nicknameRemoved: boolean;
  suspensions: SuspensionRow[];
  reports: { total: number; open: number };
};

export type UserResponse = { user: UserDetail };

// 신고한 자리. room(이웃 방 주인, 건물 칸이나 방 열쇠로 연 방)과 cheer(소식의 응원한 이웃)는 닉네임 신고, guestbook은 방명록 글 신고다
export type ReportSource = 'room' | 'guestbook' | 'cheer';

// open은 처리할 신고(먼저 들어온 순), closed는 처리한 신고(늦게 처리한 순)
export type ReportStatus = 'open' | 'closed';

// 신고 목록 한 줄. 닉네임·글 사본은 상세에서만 준다. 회원 번호는 탈퇴하면 null이다
export type ReportListRow = {
  id: number;
  createdAt: string;
  source: ReportSource;
  reason: ReportReason;
  reporterId: number | null;
  reportedId: number | null;
  closedAt: string | null;
  closedBy: string | null;
  removedBody: boolean;
  removedNickname: boolean;
};

export type ReportPage = Page<ReportListRow> & { status: ReportStatus };

// 신고 한 건. nickname·body는 신고할 때의 사본이다. current.nickname은 신고당한 회원의 지금 닉네임(탈퇴했으면 member가 false),
// entry는 글 신고의 글이 있는지(present), 지워졌는지(removed), 30일이 지나거나 탈퇴로 사라졌는지(gone)다(글 신고가 아니면 null).
// history는 신고당한 회원이 받은 모든 신고 수, 그 가운데 처리할 것, 처리하며 글·닉네임을 지운 것이고, 탈퇴했으면 null이다
export type ReportDetail = ReportListRow & {
  nickname: string | null;
  body: string | null;
  current: {
    member: boolean;
    nickname: string | null;
    entry: 'present' | 'removed' | 'gone' | null;
  };
  history: { total: number; open: number; removed: number } | null;
};

export type ReportResponse = { report: ReportDetail };

// 처리한 신고와, 글·닉네임을 지우며 같이 닫은 같은 대상의 신고 번호
export type ReportCloseResponse = { closedIds: number[] };
