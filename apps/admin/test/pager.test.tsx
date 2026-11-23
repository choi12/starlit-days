// 쪽 이동 링크가 지금 주소의 다른 쿼리(기간)를 그대로 두고 쪽만 바꾸며, 한 쪽뿐이면 보이지 않는지 확인한다
import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Pager } from '../app/pager';

function renderPager(url: string, total: number, page: number) {
  const Stub = createRoutesStub([
    {
      path: '/access-logs',
      Component: () => (
        <>
          <p>목록</p>
          <Pager page={page} pageSize={50} total={total} />
        </>
      ),
    },
  ]);
  return render(<Stub initialEntries={[url]} />);
}

describe('쪽 이동', () => {
  it('기간 쿼리는 두고 쪽만 바꾼 이전·다음 링크를 둔다', async () => {
    renderPager('/access-logs?from=2026-11-01&to=2026-11-30&page=2', 160, 2);
    expect(await screen.findByText('2 / 4쪽')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: '이전' }).getAttribute('href'),
    ).toBe('/access-logs?from=2026-11-01&to=2026-11-30&page=1');
    expect(
      screen.getByRole('link', { name: '다음' }).getAttribute('href'),
    ).toBe('/access-logs?from=2026-11-01&to=2026-11-30&page=3');
  });

  it('첫 쪽에는 이전이, 마지막 쪽에는 다음이 없다', async () => {
    renderPager('/access-logs', 100, 1);
    expect(await screen.findByText('1 / 2쪽')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '이전' })).toBeNull();
    expect(screen.getByRole('link', { name: '다음' })).toBeTruthy();
  });

  it('한 쪽뿐이면 그리지 않는다', async () => {
    renderPager('/access-logs', 50, 1);
    await screen.findByText('목록');
    expect(screen.queryByRole('navigation', { name: '쪽 이동' })).toBeNull();
  });
});
