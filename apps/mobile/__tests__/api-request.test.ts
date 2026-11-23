// api 요청이 경로에 끼워 넣은 값을 조각마다 인코딩하고, 서버가 답하지 않으면 시간 제한으로 끝내 연결 오류로 알리는지 확인하는 테스트
import { apiPath, REQUEST_TIMEOUT_MS, request } from '../src/auth/api';
import { errorMessage } from '../src/auth/messages';
import { shouldRetry } from '../src/query/client';

jest.mock('../src/auth/google', () => ({ googleErrorMessage: () => null }));

afterEach(() => {
  jest.restoreAllMocks();
});

test('끼워 넣은 값은 조각마다 인코딩해 「/」·「?」·「#」가 경로를 바꾸지 못한다', () => {
  expect(apiPath`/handles/${'a/b?c#d'}`).toBe('/handles/a%2Fb%3Fc%23d');
  expect(apiPath`/todos/${12}/completions/${'2026-11-24'}`).toBe(
    '/todos/12/completions/2026-11-24',
  );
  expect(apiPath`/todos?date=${'2026-11-24'}`).toBe('/todos?date=2026-11-24');
  expect(apiPath`/me/neighbors`).toBe('/me/neighbors');
});

test('서버가 답하지 않으면 시간 제한으로 요청을 끊고, 연결 오류처럼 알리고 다시 보낸다', async () => {
  const timer = new AbortController();
  const timeout = jest
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(timer.signal);
  // 답하지 않다가 요청이 끊기면 그때 실패하는 서버
  globalThis.fetch = jest.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init.signal!.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        ),
      ),
  ) as unknown as typeof fetch;

  const waiting = request('GET', '/me', { token: 'session-1' });
  expect(timeout).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
  timer.abort();
  const error = await waiting.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(TypeError);
  expect(errorMessage(error)).toBe('인터넷 연결을 확인하고 다시 해 주세요.');
  expect(shouldRetry(0, error)).toBe(true);
});
