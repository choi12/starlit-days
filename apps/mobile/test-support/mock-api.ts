// 앱 테스트가 함께 쓰는 가짜 api 서버와 가짜 보안 저장소
export type Call = {
  method: string;
  path: string;
  authorization: string | undefined;
  body: unknown;
};

type Handler = (method: string, path: string) => [number, unknown?];

// fetch를 바꿔 끼우고, 받은 요청을 calls에 쌓는다
export function mockApi(handler: Handler): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    // 쿼리가 있으면 경로 뒤에 붙인다(/todos?date=2026-11-20)
    const { pathname, search } = new URL(url);
    const path = pathname + search;
    const method = init.method ?? 'GET';
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({
      method,
      path,
      authorization: headers.Authorization,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const [status, body] = handler(method, path);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response;
  }) as typeof fetch;
  return calls;
}
