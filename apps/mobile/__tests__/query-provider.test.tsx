// 서버 데이터 캐시가 로그인한 회원 화면을 벗어나면 비워지는지와, 받는 요청을 망 오류·5xx일 때만 두 번까지 다시 보내는지 확인하는 테스트
import { render } from '@testing-library/react-native';

import { ApiError } from '../src/auth/api';
import { shouldRetry } from '../src/query/client';
import { QueryProvider } from '../src/query/query-provider';
import { testQueryClient } from '../test-support/query';

let mockStatus = 'signed-in';
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({ status: mockStatus, refreshTimeZone: jest.fn() }),
}));

beforeEach(() => {
  mockStatus = 'signed-in';
});

test('로그아웃하거나 정지되면 받아 둔 데이터를 지운다', async () => {
  for (const next of ['signed-out', 'suspended']) {
    mockStatus = 'signed-in';
    const client = testQueryClient();
    client.setQueryData(['todos', 'day', 'today'], { today: '2026-11-18' });
    const { rerender } = await render(
      <QueryProvider client={client}>{null}</QueryProvider>,
    );
    expect(client.getQueryData(['todos', 'day', 'today'])).toEqual({
      today: '2026-11-18',
    });

    mockStatus = next;
    await rerender(<QueryProvider client={client}>{null}</QueryProvider>);
    expect(client.getQueryData(['todos', 'day', 'today'])).toBeUndefined();
  }
});

test('망 오류와 서버 오류(5xx)는 두 번까지 다시 보내고, 4xx는 다시 보내지 않는다', () => {
  const network = new TypeError('Network request failed');
  expect(shouldRetry(0, network)).toBe(true);
  expect(shouldRetry(1, network)).toBe(true);
  expect(shouldRetry(2, network)).toBe(false);
  expect(shouldRetry(0, new ApiError(503, undefined))).toBe(true);
  for (const status of [400, 401, 403, 404, 409, 429]) {
    expect(shouldRetry(0, new ApiError(status, undefined))).toBe(false);
  }
});
