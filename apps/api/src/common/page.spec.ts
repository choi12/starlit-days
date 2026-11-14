// 관리자 목록의 쪽 번호와 경로 번호 검사를 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { parseId, parsePage } from './page.js';

describe('parsePage', () => {
  it('없으면 1쪽이고 양의 정수만 받는다', () => {
    expect(parsePage({})).toBe(1);
    expect(parsePage({ page: '3' })).toBe(3);
    for (const page of ['0', '-1', '1.5', 'abc', '', ['1', '2']]) {
      expect(parsePage({ page }), JSON.stringify(page)).toBeNull();
    }
  });
});

describe('parseId', () => {
  it('INT UNSIGNED 범위의 양의 정수만 받는다', () => {
    expect(parseId('1')).toBe(1);
    expect(parseId('4294967295')).toBe(4_294_967_295);
    for (const id of ['0', '01', '-1', '1.5', '1e3', 'abc', '4294967296']) {
      expect(parseId(id), id).toBeNull();
    }
  });
});
