// 펫 이름과 닉네임, 핸들 본문의 글자를 검사한다. 이름 규칙은 앱과 같이 쓰는 그림 패키지의 normalizeName, 핸들 규칙은 shared의 normalizeHandle이다
import { normalizeName } from '@starlit-days/pixel-art';
import { normalizeHandle } from '@starlit-days/shared';
import { z } from 'zod';

// 규칙에 맞춘 이름(NFC, 앞뒤 공백 없이, 가운데 공백은 하나)으로 바꾼다
export const nameText = z.string().transform((value, ctx) => {
  const name = normalizeName(value);
  if (name === null) {
    ctx.addIssue({ code: 'custom', message: '이름 규칙에 맞지 않음' });
    return z.NEVER;
  }
  return name;
});

// 금칙어는 컨트롤러가 따로 본다(다른 오류 코드로 답한다)
export const nicknameBody = z.object({ nickname: nameText });

// 소문자로 맞춘 핸들(앞의 @ 없이). 금칙어는 닉네임처럼 컨트롤러가 따로 본다
export const handleBody = z.object({
  handle: z.string().transform((value, ctx) => {
    const handle = normalizeHandle(value);
    if (handle === null) {
      ctx.addIssue({ code: 'custom', message: '핸들 규칙에 맞지 않음' });
      return z.NEVER;
    }
    return handle;
  }),
});

// 앱이 보여 준 이용 규칙의 판(shared의 RULES_VERSION)
export const rulesAgreementBody = z.object({ version: z.string().max(10) });
