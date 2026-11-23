// 관리자 api 함수가 빈 값을 쿼리에서 빼고, 세션이 끝나면 null을, 서버 오류 코드는 ApiError로 주며, 오류를 안내 문구로 바꾸는지 확인한다
import { WebAuthnError } from '@simplewebauthn/browser';
import { describe, expect, it } from 'vitest';
import {
  ApiError,
  errorMessage,
  fetchReports,
  fetchUser,
  postJson,
} from '../app/api';
import { fakeApi } from './support';

describe('api 함수', () => {
  it('빈 값은 쿼리에서 빼고 넣은 값만 보낸다', async () => {
    const sent = fakeApi({ 'GET /reports': { body: { rows: [] } } });
    await fetchReports('', '');
    await fetchReports('closed', '2');
    expect(sent.map(({ url }) => url)).toEqual([
      '/reports',
      '/reports?status=closed&page=2',
    ]);
  });

  it('세션이 끝났으면(401) null이다', async () => {
    fakeApi({ 'GET /users/3': { status: 401 } });
    expect(await fetchUser('3')).toBeNull();
  });

  it('서버가 준 오류 코드를 ApiError에 담고, 안내 문구로 바꾼다', async () => {
    fakeApi({
      'GET /reports': { status: 400, body: { error: 'invalid-page' } },
    });
    const error = await fetchReports('open', '99').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'invalid-page' });
    expect(errorMessage(error)).toBe('없는 쪽입니다.');
  });

  it('본문은 JSON으로 보내 응답을 돌려주고, 204면 아무것도 돌려주지 않는다', async () => {
    const sent = fakeApi({
      'POST /signups/search': { body: { signup: null } },
      'POST /logout': { status: 204 },
    });
    expect(
      await postJson('/signups/search', { email: 'a@example.com' }),
    ).toEqual({ signup: null });
    expect(await postJson('/logout')).toBeUndefined();
    expect(sent).toEqual([
      {
        method: 'POST',
        url: '/signups/search',
        body: { email: 'a@example.com' },
      },
      { method: 'POST', url: '/logout', body: null },
    ]);
  });

  it('모르는 오류는 너무 많은 시도·서버 문제·그 밖으로 나눠 안내한다', () => {
    expect(errorMessage(new ApiError(429, undefined))).toBe(
      '시도가 너무 많습니다. 1분 뒤 다시 시도해 주세요.',
    );
    expect(errorMessage(new ApiError(500, 'oops'))).toBe(
      '서버에서 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.',
    );
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(
      '문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.',
    );
  });

  it('패스키 확인을 취소하면(NotAllowedError) 다시 하라고 안내한다', () => {
    const cancelled = new WebAuthnError({
      message: 'cancelled',
      code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
      cause: Object.assign(new Error('denied'), { name: 'NotAllowedError' }),
    });
    expect(errorMessage(cancelled)).toBe(
      '패스키 확인을 취소했거나 시간이 지났습니다. 다시 시도해 주세요.',
    );
  });
});
