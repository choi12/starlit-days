// 신고 상세가 고른 조치(글·닉네임 지우기)를 보내고 같이 닫힌 신고를 알리며, 그 사이 바뀐 대상은 오류로 안내하고,
// 없는 신고(처리하는 사이 없어진 신고 포함)는 그렇게 알리는지 확인한다
import type { ReportDetail } from '@starlit-days/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import * as report from '../app/routes/report';
import { fakeApi, stubRoute } from './support';

const OPEN: ReportDetail = {
  id: 5,
  createdAt: '2026-11-20T01:00:00.000Z',
  source: 'guestbook',
  reason: 'abuse',
  reporterId: 2,
  reportedId: 3,
  closedAt: null,
  closedBy: null,
  removedBody: false,
  removedNickname: false,
  nickname: '심술쟁이',
  body: '나쁜 말',
  current: { member: true, nickname: '심술쟁이', entry: 'present' },
  history: { total: 3, open: 3, removed: 0 },
};

function renderReport() {
  const Stub = createRoutesStub([stubRoute('/reports/:id', report)]);
  return render(<Stub initialEntries={['/reports/5']} />);
}

describe('신고 상세', () => {
  it('고른 조치를 보내고, 같은 대상의 신고도 함께 닫았다고 알린다', async () => {
    const sent = fakeApi({
      'GET /reports/5': [
        { body: { report: OPEN } },
        {
          body: {
            report: {
              ...OPEN,
              closedAt: '2026-11-21T01:00:00.000Z',
              closedBy: 'choi12',
              removedBody: true,
              removedNickname: true,
            },
          },
        },
      ],
      'POST /reports/5/close': { body: { closedIds: [5, 6, 9] } },
    });
    renderReport();

    fireEvent.click(await screen.findByLabelText('글 지우기'));
    fireEvent.click(screen.getByLabelText('닉네임 “심술쟁이” 지우기'));
    fireEvent.click(screen.getByRole('button', { name: '처리하기' }));

    expect(
      await screen.findByText(
        '처리했습니다. 같은 대상의 신고 6, 9번도 함께 닫았습니다.',
      ),
    ).toBeTruthy();
    expect(sent).toContainEqual({
      method: 'POST',
      url: '/reports/5/close',
      body: { removeBody: true, removeNickname: '심술쟁이' },
    });
    // 처리한 신고는 다시 받아 처리 결과를 보이고, 처리 폼은 없다
    expect(await screen.findByText('글 지움, 닉네임 지움')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '처리하기' })).toBeNull();
  });

  it('아무것도 고르지 않으면 조치 없이 닫는다', async () => {
    const sent = fakeApi({
      'GET /reports/5': { body: { report: OPEN } },
      'POST /reports/5/close': { body: { closedIds: [5] } },
    });
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: '처리하기' }));
    expect(await screen.findByText('처리했습니다.')).toBeTruthy();
    expect(sent).toContainEqual({
      method: 'POST',
      url: '/reports/5/close',
      body: { removeBody: false, removeNickname: null },
    });
  });

  it('그 사이 닉네임이 바뀌었으면 다시 보라고 안내한다', async () => {
    fakeApi({
      'GET /reports/5': { body: { report: OPEN } },
      'POST /reports/5/close': {
        status: 409,
        body: { error: 'nickname-changed' },
      },
    });
    renderReport();
    fireEvent.click(await screen.findByLabelText('닉네임 “심술쟁이” 지우기'));
    fireEvent.click(screen.getByRole('button', { name: '처리하기' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      '그 사이 닉네임이 바뀌었습니다. 새로 보고 다시 처리해 주세요.',
    );
  });

  it('처리하는 사이 신고가 없어졌으면(404) 없는 신고라고 알린다', async () => {
    fakeApi({
      'GET /reports/5': { body: { report: OPEN } },
      'POST /reports/5/close': { status: 404, body: { error: 'not-found' } },
    });
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: '처리하기' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      '없는 신고입니다.',
    );
  });

  it('없는 신고는 그렇게 알린다', async () => {
    fakeApi({
      'GET /reports/5': { status: 404, body: { error: 'not-found' } },
    });
    renderReport();
    expect((await screen.findByRole('alert')).textContent).toBe(
      '없는 신고입니다.',
    );
  });
});
