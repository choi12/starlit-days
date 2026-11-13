// main.ts와 e2e 테스트가 함께 쓰는 HTTP 어댑터 옵션과 앱 설정
import { ConfigService } from '@nestjs/config';
import type {
  NestNodeApplication,
  NodeAdapterOptions,
} from '@nestjs/platform-node';
import type { Env } from './config/env.js';

export const nodeAdapterOptions: NodeAdapterOptions = {
  // 운영에서 api는 서버 밖에 포트를 열지 않고, 같은 Docker 네트워크(사설 주소)의 Caddy만 요청을 넘긴다.
  // Caddy는 클라이언트가 보낸 X-Forwarded-For를 버리고 실제 주소로 채우므로, 사설 주소에서 온 요청만 그 값을 믿어
  // req.ip(요청 제한의 기준)를 클라이언트 IP로 읽는다. 루프백(로컬 개발, 컨테이너 상태 검사)은 믿지 않는다
  trustProxy: 'uniquelocal',
};

export function setupApp(app: NestNodeApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  // 소개 사이트와 api는 출처가 달라서, 사이트 출처의 신청·방문 요청만 브라우저가 보내게 한다.
  // 쿠키는 쓰지 않는다. 미리 확인한 결과는 2시간(크롬의 최댓값) 동안 다시 묻지 않는다
  app.enableCors({
    origin: config.get('SITE_ORIGIN', { infer: true }),
    methods: ['POST'],
    allowedHeaders: ['Content-Type'],
    maxAge: 7200,
  });
}
