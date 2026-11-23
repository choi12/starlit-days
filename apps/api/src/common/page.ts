// 관리자 목록 api의 쪽 번호(?page=)와 관리자·회원 api 경로의 번호(:id)를 검사한다
import { z } from 'zod';

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
});

// 쪽은 1부터이고 없으면 1이다. 모양이 틀리면 null
export function parsePage(query: unknown): number | null {
  const parsed = pageQuery.safeParse(query);
  return parsed.success ? parsed.data.page : null;
}

// MySQL INT UNSIGNED 범위의 양의 정수만 받는다. 아니면 null
export function parseId(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= 4_294_967_295 ? id : null;
}
