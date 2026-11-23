// 앱 로그인·체험판 세션·내 정보 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
import type { ReportReason } from '../rules.ts';

// 구글 로그인의 결과. signup-required면 서버는 아무것도 저장하지 않았고, signup-blocked는 지운 계정이라 until까지 같은 구글 계정으로
// 다시 가입할 수 없다는 뜻이다. 가입 요청은 signed-in만 돌려준다
export type LoginResult =
  | { status: 'signed-in'; token: string }
  | { status: 'signup-required' }
  | { status: 'signup-blocked'; until: string };

// 웹 체험판의 「체험해 보기」로 만든 체험 마을 회원의 세션 토큰
export type DemoSession = { token: string };

// 회원이 펫마다 지은 이름. 없는 펫은 아직 이름을 묻지 않았고, null이면 「그대로 둘래」라 기본 이름을 쓴다
export type PetNames = Partial<Record<PetKind, string | null>>;

// avatar가 null이면 아직 나·펫 모습을 고르지 않아 앱은 꾸미기 화면으로 보낸다.
// nickname이 null이거나 rulesVersion(가장 최근에 동의한 이용 규칙 판, 없으면 null)이 지금 판이 아니면 앱은 모습 다음에 닉네임 화면으로 보낸다.
// dayStartHour가 null이면 아직 하루가 바뀌는 시각을 고르지 않아 앱은 닉네임 다음에 그 화면으로 보낸다.
// nicknameRemoved는 관리자가 신고를 처리하며 닉네임을 지웠고 회원이 아직 새로 짓지 않았다는 뜻이다. 앱은 닉네임 화면에 까닭을 띄운다.
// suspension은 관리자가 정지한 회원의 끝나는 때와 어긴 이용 규칙이고, 있으면 앱은 정지 화면만 보인다.
// handle은 친구가 나를 찾는 핸들(@ 없이 소문자)이다. 가입할 때 서버가 만들어 늘 있다.
// friends는 친구 화면에서 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지다.
// demo는 웹 체험판의 체험 회원이면 그 마을이 지워지는 때다. 시각은 모두 ISO 8601이다
export type Me = {
  id: number;
  createdAt: string;
  suspension: { endsAt: string; reason: ReportReason } | null;
  avatar: Avatar | null;
  nickname: string | null;
  nicknameRemoved: boolean;
  rulesVersion: string | null;
  handle: string;
  petNames: PetNames;
  dayStartHour: number | null;
  timeZone: string | null;
  friends: boolean;
  demo: { expiresAt: string } | null;
};
