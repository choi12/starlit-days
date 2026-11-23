// 앱이 서버 데이터를 받아 두는 TanStack Query 클라이언트를 만든다. 받는 요청만 망 오류·서버 오류일 때 두 번까지 다시 보낸다
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../auth/api';

// 다시 보내도 답이 같은 4xx(없음·권한·검사 실패)는 바로 알린다. fetch가 던진 망 오류와 5xx만 다시 보낸다(1초, 2초 뒤).
// 저장 요청(뮤테이션)은 라이브러리 기본값대로 다시 보내지 않는다
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  return !(error instanceof ApiError) || error.status >= 500;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: shouldRetry } },
  });
}
