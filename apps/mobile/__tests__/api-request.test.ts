// api 경로에 끼워 넣은 값을 조각마다 인코딩하는지 확인하는 테스트
import { apiPath } from '../src/auth/api';

test('끼워 넣은 값은 조각마다 인코딩해 「/」·「?」·「#」가 경로를 바꾸지 못한다', () => {
  expect(apiPath`/handles/${'a/b?c#d'}`).toBe('/handles/a%2Fb%3Fc%23d');
  expect(apiPath`/todos/${12}/completions/${'2026-11-24'}`).toBe(
    '/todos/12/completions/2026-11-24',
  );
  expect(apiPath`/todos?date=${'2026-11-24'}`).toBe('/todos?date=2026-11-24');
  expect(apiPath`/me/neighbors`).toBe('/me/neighbors');
});
