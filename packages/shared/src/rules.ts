// 닉네임처럼 다른 회원에게 보이는 것에 적용하는 이용 규칙의 판과 본문. 앱이 본문을 보여 주고 동의받으며, 서버는 동의한 판을 검사한다

// 본문을 고치면 이 값을 바꾼다. 누가 어느 규칙에 동의했는지 남기기 위해서다. 바뀌면 회원은 다음에 앱을 열 때 다시 동의한다.
export const RULES_VERSION = '2026-11-24';

export type RuleSection = { title: string; items: readonly string[] };

export const RULES: { intro: string; sections: readonly RuleSection[] } = {
  intro:
    '닉네임과 앱에 남기는 글은 다른 회원에게 보여요. 모두가 편하게 지낼 수 있도록 아래 규칙을 지켜 주세요.',
  sections: [
    // 신고 사유(REPORT_REASONS)가 이 목록과 같은 순서로 하나씩 이어진다. 바꾸면 사유도 같이 바꾼다
    {
      title: '이런 말과 행동은 안 돼요',
      items: [
        '욕설, 다른 사람이나 집단(성별·나이·장애·출신·종교 등)을 깎아내리거나 미워하는 말',
        '성적인 말, 다른 사람을 불쾌하게 하는 말',
        '다른 회원을 괴롭히거나 겁주는 말',
        '전화번호·주소·메신저 아이디·SNS 계정처럼 나나 다른 사람을 찾아낼 수 있는 정보',
        '운영자나 다른 사람인 척하기',
        '광고, 같은 글을 되풀이해 남기기',
        '법을 어기거나 어기도록 부추기는 말',
      ],
    },
    {
      title: '규칙을 어기면',
      items: [
        '규칙에 맞지 않는 닉네임과 글은 지울 수 있어요.',
        '어긴 정도와 횟수에 따라 앱 이용을 정지하거나 계정을 지울 수 있어요. 계정을 지우면 1년 동안 다시 가입할 수 없어요.',
      ],
    },
  ],
};

// 신고 사유. 위 금지 행동과 같은 순서로 하나씩 이어진다. 닉네임 신고와 글 신고가 같이 쓰고, 앱이 고르게 하고 서버가 검사한다
export const REPORT_REASONS = [
  'abuse',
  'sexual',
  'harassment',
  'personal-info',
  'impersonation',
  'spam',
  'illegal',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  abuse: '욕설·비하',
  sexual: '성적인 말',
  harassment: '괴롭힘·위협',
  'personal-info': '개인정보',
  impersonation: '사칭',
  spam: '광고·도배',
  illegal: '불법',
};
