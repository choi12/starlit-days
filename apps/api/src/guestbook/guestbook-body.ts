// 방명록 글 본문을 검사한다. 규칙은 앱과 같이 쓰는 shared의 normalizeGuestbookText다
import { normalizeGuestbookText } from '@starlit-days/shared';
import { z } from 'zod';

// 한 줄로 맞춘 글(1~50자)로 바꾼다. 욕설은 컨트롤러가 따로 본다(다른 오류 코드로 답한다)
export const guestbookBody = z.object({
  body: z.string().transform((value, ctx) => {
    const text = normalizeGuestbookText(value);
    if (text === null) {
      ctx.addIssue({ code: 'custom', message: '방명록 글 규칙에 맞지 않음' });
      return z.NEVER;
    }
    return text;
  }),
});
