// 관리자 접속기록 점검 화면. 기간을 골라 누가·언제·어디서·무엇을·어느 신청에 했는지 본다
import { ACCESS_ACTION_LABELS, type AccessAction } from '@starlit-days/shared';
import { redirect } from 'react-router';
import {
  type AccessLogRow,
  ApiError,
  errorMessage,
  fetchAccessLogs,
  type Page,
} from '../api';
import { count, dateTime } from '../format';
import { Pager } from '../pager';
import { PeriodForm, periodLabel } from '../period-form';
import type { Route } from './+types/access-logs';

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = params.get('page') ?? '';
  try {
    const logs = await fetchAccessLogs(from, to, page);
    if (!logs) throw redirect('/login');
    return { from, to, logs, error: null };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 400) {
      return { from, to, logs: null, error: errorMessage(caught) };
    }
    throw caught;
  }
}

function actionLabel(action: string): string {
  return ACCESS_ACTION_LABELS[action as AccessAction] ?? action;
}

export default function AccessLogs({ loaderData }: Route.ComponentProps) {
  const { from, to, logs, error } = loaderData;
  return (
    <main className="page">
      <h1>접속기록</h1>
      <p className="note intro">
        매달 지난 달 기록에서 직접 하지 않은 로그인·패스키 등록·삭제나 한꺼번에
        많은 조회가 없는지 확인합니다. 기록은 1년 넘게 보관하고, 관리자
        화면에서는 고치거나 지울 수 없습니다.
      </p>
      <PeriodForm from={from} to={to} resetTo="/access-logs" />
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        logs && <LogTable logs={logs} period={periodLabel(from, to)} />
      )}
    </main>
  );
}

function LogTable({
  logs,
  period,
}: {
  logs: Page<AccessLogRow>;
  period: string;
}) {
  return (
    <section aria-labelledby="logs-title">
      <h2 id="logs-title">
        기록{' '}
        <span className="caption">
          {period} · 모두 {count.format(logs.total)}건 · 한국 시간
        </span>
      </h2>
      {logs.rows.length === 0 ? (
        <p className="note">이 기간에는 기록이 없습니다.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">시각</th>
                <th scope="col" className="text">
                  관리자
                </th>
                <th scope="col" className="text">
                  접속지(IP)
                </th>
                <th scope="col" className="text">
                  업무
                </th>
                <th scope="col" className="text">
                  덧붙임
                </th>
                <th scope="col" className="text">
                  대상 번호
                </th>
              </tr>
            </thead>
            <tbody>
              {logs.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    {dateTime.format(new Date(row.createdAt))}
                  </th>
                  <td className="text">{row.adminName}</td>
                  <td className="text">{row.ip}</td>
                  <td className="text">{actionLabel(row.action)}</td>
                  <td className="text">{row.detail ?? '–'}</td>
                  <td className="text ids">
                    {row.signupIds.length === 0 && row.userIds.length === 0
                      ? '–'
                      : null}
                    <SubjectIds label="신청" ids={row.signupIds} />
                    <SubjectIds label="회원" ids={row.userIds} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={logs.page} pageSize={logs.pageSize} total={logs.total} />
    </section>
  );
}

// 신청 번호와 회원 번호를 이름을 붙여 보인다. 목록 보기는 한 번에 50건까지 남아서, 많으면 건수만 보이고 펼쳐서 번호를 본다
function SubjectIds({ label, ids }: { label: string; ids: number[] }) {
  if (ids.length === 0) return null;
  if (ids.length <= 3) {
    return (
      <div>
        {label} {ids.join(', ')}
      </div>
    );
  }
  return (
    <details>
      <summary>
        {label} {count.format(ids.length)}건
      </summary>
      {ids.join(', ')}
    </details>
  );
}
