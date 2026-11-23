// e2e 테스트가 같이 쓰는 api 앱 띄우기, 테스트마다 다른 클라이언트 주소, 회원(Bearer 토큰)·관리자(쿠키) 요청
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { nodeAdapterOptions, setupApp } from '../../src/app-setup.js';
import { AppModule } from '../../src/app.module.js';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// main.ts처럼 Node 어댑터에 CORS·프록시 설정까지 얹어 띄운다. configure로 공급자를 바꿔 끼운다
export async function startTestApp(
  configure: (builder: TestingModuleBuilder) => TestingModuleBuilder = (
    builder,
  ) => builder,
): Promise<NestNodeApplication> {
  const moduleRef = await configure(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();
  const app = moduleRef.createNestApplication<NestNodeApplication>(
    new NodeAdapter(nodeAdapterOptions),
  );
  setupApp(app);
  await app.init();
  return app;
}

// 요청 제한이 테스트끼리 섞이지 않게 테스트마다 다른 클라이언트 IP(문서용 TEST-NET-3)를 쓴다.
// vitest가 테스트 파일마다 모듈을 새로 읽어서 파일마다 1부터 센다
let nextClient = 1;
export function newClient(): string {
  return `203.0.113.${nextClient++}`;
}

type Body = { body?: unknown };

function json({ body }: Body) {
  return {
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    payload: body === undefined ? undefined : JSON.stringify(body),
  };
}

// 앱 회원 요청. 세션 토큰을 Bearer로 보내고, 토큰이 없으면 로그인하지 않은 요청이다
export function memberRequest(
  app: NestNodeApplication,
  client: string,
  method: Method,
  url: string,
  { token, body }: Body & { token?: string } = {},
) {
  const { headers, payload } = json({ body });
  return app.inject({
    method,
    url,
    headers: {
      ...(token !== undefined && { authorization: `Bearer ${token}` }),
      ...headers,
    },
    payload,
    remoteAddress: client,
  });
}

// 관리자 요청. 세션은 쿠키로 보내고, 상태를 바꾸는 요청이 같은 출처 검사를 통과하게 기본으로 Sec-Fetch-Site: same-origin을 붙인다
export function adminRequest(
  app: NestNodeApplication,
  client: string,
  method: Method,
  url: string,
  {
    body,
    cookies = {},
    headers = { 'sec-fetch-site': 'same-origin' },
  }: Body & {
    cookies?: Record<string, string>;
    headers?: Record<string, string>;
  } = {},
) {
  const { headers: type, payload } = json({ body });
  return app.inject({
    method,
    url,
    headers: { ...headers, ...type },
    cookies,
    payload,
    remoteAddress: client,
  });
}
