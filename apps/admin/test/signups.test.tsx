// 신청 명단이 가린 목록을 보이고, 주소로 찾을 때 주소를 쿼리에 남기지 않고 목록을 다시 받지 않으며(접속기록),
// 삭제는 확인을 거친 뒤 보내고 목록을 다시 받는지 확인한다
import type { SignupDetail, SignupListRow } from '@starlit-days/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import * as signups from '../app/routes/signups';
import { fakeApi, stubRoute } from './support';

const ROW: SignupListRow = {
  id: 7,
  maskedEmail: 'ha***@example.com',
  createdAt: '2026-11-20T01:00:00.000Z',
  utmSource: 'instagram',
  consentVersion: '2026-11-13',
  newsletterOptIn: true,
};

const DETAIL: SignupDetail = {
  id: 7,
  email: 'haneul@example.com',
  goal: null,
  newsletterOptIn: false,
  newsletterConsentAt: null,
  utmSource: 'instagram',
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  consentVersion: '2026-11-13',
  createdAt: '2026-11-20T01:00:00.000Z',
};

const LIST = { rows: [ROW], total: 1, page: 1, pageSize: 50 };

function renderSignups() {
  const Stub = createRoutesStub([stubRoute('/signups', signups)]);
  return render(<Stub initialEntries={['/signups']} />);
}

async function search(email: string) {
  fireEvent.change(await screen.findByLabelText('이메일 주소'), {
    target: { value: email },
  });
  fireEvent.click(screen.getByRole('button', { name: '찾기' }));
}

const lists = (sent: { method: string; url: string }[]) =>
  sent.filter(({ method, url }) => method === 'GET' && url === '/signups');

describe('신청 명단', () => {
  it('가린 주소로 목록을 보인다', async () => {
    fakeApi({ 'GET /signups': { body: LIST } });
    renderSignups();
    expect(await screen.findByText('ha***@example.com')).toBeTruthy();
    expect(screen.queryByText('haneul@example.com')).toBeNull();
  });

  it('주소로 찾으면 본문으로 보내고, 목록은 다시 받지 않는다', async () => {
    const sent = fakeApi({
      'GET /signups': { body: LIST },
      'POST /signups/search': { body: { signup: DETAIL } },
    });
    renderSignups();
    await search('haneul@example.com');

    expect(await screen.findByText('haneul@example.com')).toBeTruthy();
    expect(sent).toContainEqual({
      method: 'POST',
      url: '/signups/search',
      body: { email: 'haneul@example.com' },
    });
    expect(sent.some(({ url }) => url.includes('haneul'))).toBe(false);
    expect(lists(sent)).toHaveLength(1);
  });

  it('찾는 주소로 신청한 기록이 없으면 그렇게 알린다', async () => {
    fakeApi({
      'GET /signups': { body: LIST },
      'POST /signups/search': { body: { signup: null } },
    });
    renderSignups();
    await search('nobody@example.com');
    expect(
      await screen.findByText('이 주소로 신청한 기록이 없습니다.'),
    ).toBeTruthy();
  });

  it('삭제는 확인 뒤에 보내고, 취소하면 보내지 않는다', async () => {
    const sent = fakeApi({
      'GET /signups': [
        { body: LIST },
        { body: { ...LIST, rows: [], total: 0 } },
      ],
      'POST /signups/search': { body: { signup: DETAIL } },
      'DELETE /signups/7': { status: 204 },
    });
    renderSignups();
    await search('haneul@example.com');

    fireEvent.click(await screen.findByRole('button', { name: '신청 삭제' }));
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    fireEvent.click(screen.getByRole('button', { name: '신청 삭제' }));
    expect(
      screen.getByText('이 신청을 지우면 되돌릴 수 없습니다. 지울까요?'),
    ).toBeTruthy();
    expect(sent.some(({ method }) => method === 'DELETE')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: '지우기' }));
    expect(await screen.findByText('7번 신청을 지웠습니다.')).toBeTruthy();
    expect(sent).toContainEqual({
      method: 'DELETE',
      url: '/signups/7',
      body: null,
    });
    // 지운 뒤에는 목록을 다시 받는다
    expect(lists(sent)).toHaveLength(2);
  });
});
