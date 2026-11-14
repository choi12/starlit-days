// 세션 토큰·개인정보를 담은 응답을 브라우저나 중간 서버가 저장하지 않게 하는 미들웨어(OWASP: 민감한 응답)
import type { IncomingMessage, ServerResponse } from 'node:http';

export function noStore(
  _req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}
