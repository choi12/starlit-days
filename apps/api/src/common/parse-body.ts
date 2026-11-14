// 요청 본문을 Zod 스키마로 검사하고, 틀리면 400 invalid-body로 끝낸다
import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new BadRequestException({ error: 'invalid-body' });
  return parsed.data;
}
