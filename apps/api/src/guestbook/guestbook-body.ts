// 방명록 글 본문을 검사한다. 규칙은 앱과 같이 쓰는 shared의 normalizeGuestbookText다
import { BadRequestException } from '@nestjs/common';
import { normalizeGuestbookText } from '@starlit-days/shared';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { hasProfanity } from '../moderation/banned-words.js';

// 한 줄로 맞춘 글(1~50자)로 바꾼다
const guestbookBody = z.object({
  body: z.string().transform((value, ctx) => {
    const text = normalizeGuestbookText(value);
    if (text === null) {
      ctx.addIssue({ code: 'custom', message: '방명록 글 규칙에 맞지 않음' });
      return z.NEVER;
    }
    return text;
  }),
});

// 쓸 글. 규칙에 맞지 않으면 400 invalid-body, 욕설이 있으면 400 banned-word다
export function guestbookText(body: unknown): string {
  const { body: text } = parseBody(guestbookBody, body);
  if (hasProfanity(text))
    throw new BadRequestException({ error: 'banned-word' });
  return text;
}
