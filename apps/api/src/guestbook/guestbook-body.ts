// 방명록 글 본문을 검사한다. 규칙은 앱과 같이 쓰는 shared의 normalizeGuestbookText다
import { BadRequestException } from '@nestjs/common';
import { normalizeGuestbookText } from '@starlit-days/shared';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { hasProfanity } from '../moderation/banned-words.js';

// 한 줄로 맞춘 글(1~50자)과 비밀글인지(없으면 보통 글)로 바꾼다
const guestbookBody = z.object({
  body: z.string().transform((value, ctx) => {
    const text = normalizeGuestbookText(value);
    if (text === null) {
      ctx.addIssue({ code: 'custom', message: '방명록 글 규칙에 맞지 않음' });
      return z.NEVER;
    }
    return text;
  }),
  secret: z.boolean().default(false),
});

export type GuestbookPost = { body: string; secret: boolean };

// 쓸 글. 규칙에 맞지 않으면 400 invalid-body, 욕설이 있으면 400 banned-word다
export function guestbookPost(body: unknown): GuestbookPost {
  const post = parseBody(guestbookBody, body);
  if (hasProfanity(post.body))
    throw new BadRequestException({ error: 'banned-word' });
  return post;
}
