// 로그인해야 들어가는 화면의 틀이 세션이 없으면 로그인 화면으로 보내고, 관리자 이름과 시연 모드 띠를 보이며,
// 안쪽 화면이 실패해도 메뉴를 남기는지 확인한다
import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import * as screenBoundary from '../app/routes/screen-boundary';
import * as signedIn from '../app/routes/signed-in';
import { fakeApi, stubRoute } from './support';

function renderShell() {
  const Stub = createRoutesStub([
    stubRoute('/', signedIn, [
      { index: true, Component: () => <p>채널 지표 화면</p> },
    ]),
    { path: '/login', Component: () => <p>로그인 화면</p> },
  ]);
  return render(<Stub initialEntries={['/']} />);
}

describe('로그인한 화면의 틀', () => {
  it('세션이 없거나 끝났으면 로그인 화면으로 보낸다', async () => {
    fakeApi({ 'GET /me': { status: 401 } });
    renderShell();
    expect(await screen.findByText('로그인 화면')).toBeTruthy();
    expect(screen.queryByText('채널 지표 화면')).toBeNull();
  });

  it('관리자 이름과 메뉴, 시연 모드 띠를 보이고 안쪽 화면을 그린다', async () => {
    fakeApi({ 'GET /me': { body: { name: 'choi12', demo: true } } });
    renderShell();
    expect(await screen.findByText('채널 지표 화면')).toBeTruthy();
    expect(screen.getByText('choi12')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: '관리 메뉴' })).toBeTruthy();
    expect(screen.getByText('시연 모드')).toBeTruthy();
  });

  it('안쪽 화면을 불러오다 실패하면 메뉴는 두고 그 자리에 오류를 보인다', async () => {
    fakeApi({ 'GET /me': { body: { name: 'choi12', demo: false } } });
    const Stub = createRoutesStub([
      stubRoute('/', signedIn, [
        {
          Component: screenBoundary.default,
          ErrorBoundary: screenBoundary.ErrorBoundary,
          children: [
            {
              index: true,
              Component: () => <p>채널 지표 화면</p>,
              loader: () => {
                throw new Error('서버 오류');
              },
            },
          ],
        },
      ]),
    ]);
    render(<Stub initialEntries={['/']} />);
    expect(await screen.findByText('문제가 생겼습니다')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: '관리 메뉴' })).toBeTruthy();
    expect(screen.queryByText('채널 지표 화면')).toBeNull();
  });

  it('시연 모드가 아니면 띠가 없다', async () => {
    fakeApi({ 'GET /me': { body: { name: 'choi12', demo: false } } });
    renderShell();
    await screen.findByText('채널 지표 화면');
    expect(screen.queryByText('시연 모드')).toBeNull();
  });
});
