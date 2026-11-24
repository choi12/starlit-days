// 회원 상세에서 계정을 지우면 그 화면에 지웠다는 안내를 보이고(주소에는 남기지 않는다), 없는 회원은 그렇게 알리는지 확인한다
import type { UserDetail } from '@starlit-days/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import * as user from '../app/routes/user';
import { fakeApi, stubRoute } from './support';

const MEMBER: UserDetail = {
  id: 3,
  nickname: '별빛',
  createdAt: '2026-11-15T03:00:00.000Z',
  lastLoginAt: '2026-11-20T03:00:00.000Z',
  providers: ['google'],
  rulesVersion: '2026-11-24',
  suspendedUntil: null,
  nicknameRemoved: false,
  suspensions: [],
  reports: { total: 2, open: 1 },
};

function renderUser() {
  const Stub = createRoutesStub([
    stubRoute('/users/:id', user),
    { path: '/users', Component: () => <p>회원 목록 화면</p> },
  ]);
  return render(<Stub initialEntries={['/users/3']} />);
}

describe('회원 상세', () => {
  it('계정을 지우면 사유를 보내고, 다시 받은 회원이 없어도 지웠다고 알린다', async () => {
    const sent = fakeApi({
      'GET /users/3': [
        { body: { user: MEMBER } },
        { status: 404, body: { error: 'not-found' } },
      ],
      'POST /users/3/delete': { status: 204 },
    });
    renderUser();

    fireEvent.click(await screen.findByRole('button', { name: '계정 삭제' }));
    fireEvent.change(screen.getAllByLabelText('어긴 규칙')[1], {
      target: { value: 'harassment' },
    });
    fireEvent.click(screen.getByRole('button', { name: '계정 지우기' }));

    expect(
      await screen.findByText('3번 회원의 계정을 지웠습니다.'),
    ).toBeTruthy();
    expect(sent).toContainEqual({
      method: 'POST',
      url: '/users/3/delete',
      body: { reason: 'harassment' },
    });
    // 다시 받은 회원 정보는 404지만 「없는 회원」 오류 대신 안내만 보인다
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('회원 목록 화면')).toBeNull();
  });

  it('없는 회원은 그렇게 알린다', async () => {
    fakeApi({ 'GET /users/3': { status: 404, body: { error: 'not-found' } } });
    renderUser();
    expect((await screen.findByRole('alert')).textContent).toBe(
      '없는 회원입니다. 이미 탈퇴했거나 지웠습니다.',
    );
  });
});
