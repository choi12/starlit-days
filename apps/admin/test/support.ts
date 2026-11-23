// 관리자 화면 테스트의 가짜 api와, 경로 모듈을 createRoutesStub 경로로 바꾸는 도움 함수
import type { ComponentType } from 'react';
import { createRoutesStub } from 'react-router';
import { vi } from 'vitest';

type Reply = { status?: number; body?: unknown };
type Sent = { method: string; url: string; body: unknown };

// 「메서드 경로」(예: 'GET /reports', 쿼리 없이)마다 응답을 정한다. 배열이면 부를 때마다 앞에서부터 하나씩 쓴다.
// 정하지 않은 경로는 테스트가 바로 알 수 있게 500을 준다. 받은 요청은 sent에 쌓인다
export function fakeApi(replies: Record<string, Reply | Reply[]>) {
  const sent: Sent[] = [];
  const queues = new Map(
    Object.entries(replies).map(([key, reply]) => [
      key,
      Array.isArray(reply) ? [...reply] : reply,
    ]),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const url = new URL(input, 'http://admin.test');
      const path = url.pathname.replace(/^\/api\/admin/, '');
      sent.push({
        method,
        url: `${path}${url.search}`,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
      });
      const queued = queues.get(`${method} ${path}`);
      const reply = Array.isArray(queued) ? queued.shift() : queued;
      const { status = 200, body } = reply ?? { status: 500 };
      return new Response(
        status === 204 || body === undefined ? null : JSON.stringify(body),
        { status, headers: { 'Content-Type': 'application/json' } },
      );
    }),
  );
  return sent;
}

type RouteModule = {
  default: ComponentType<never>;
  clientLoader?: unknown;
  clientAction?: unknown;
  shouldRevalidate?: unknown;
};
type StubRoute = Parameters<typeof createRoutesStub>[0][number];

// 경로 모듈의 Route.* 타입은 실제 경로 트리에서 만들어져 stub과 맞지 않는다고 React Router 문서가 안내한다.
// 그래서 여기서만 타입을 넓히고, clientLoader·clientAction은 stub의 loader·action으로 그대로 돌린다
export function stubRoute(
  path: string,
  module: RouteModule,
  children?: StubRoute[],
): StubRoute {
  return {
    path,
    Component: module.default,
    loader: module.clientLoader,
    action: module.clientAction,
    shouldRevalidate: module.shouldRevalidate,
    children,
  } as StubRoute;
}
