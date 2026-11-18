// 회원이 보낸 신고 목록. 처리할 신고는 먼저 들어온 순, 처리한 신고는 늦게 처리한 순이고, 닉네임·글은 상세에서만 보인다
import { REPORT_REASON_LABELS } from '@starlit-days/shared';
import { Link, redirect } from 'react-router';
import {
  ApiError,
  errorMessage,
  fetchReports,
  type Page,
  type ReportListRow,
  type ReportStatus,
} from '../api';
import { count, dateTime } from '../format';
import { Pager } from '../pager';
import { memberLabel, outcomeLabel, SOURCE_LABELS } from '../report-labels';
import type { Route } from './+types/reports';

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const status = params.get('status') ?? '';
  const page = params.get('page') ?? '';
  try {
    const list = await fetchReports(status, page);
    if (!list) throw redirect('/login');
    return { list, error: null };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 400) {
      return { list: null, error: errorMessage(caught) };
    }
    throw caught;
  }
}

const TABS: { status: ReportStatus; label: string }[] = [
  { status: 'open', label: '처리할 신고' },
  { status: 'closed', label: '처리한 신고' },
];

export default function Reports({ loaderData }: Route.ComponentProps) {
  const { list, error } = loaderData;
  return (
    <main className="page">
      <h1>신고</h1>
      <nav className="tabs" aria-label="신고 목록">
        {TABS.map((tab) => (
          <Link
            key={tab.status}
            to={`?status=${tab.status}`}
            aria-current={list?.status === tab.status ? 'page' : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        list && <ListSection list={list} />
      )}
    </main>
  );
}

function ListSection({
  list,
}: {
  list: Page<ReportListRow> & { status: ReportStatus };
}) {
  const closed = list.status === 'closed';
  return (
    <section aria-labelledby="list-title">
      <h2 id="list-title">
        {closed ? '처리한 신고' : '처리할 신고'}{' '}
        <span className="caption">
          모두 {count.format(list.total)}건 · 한국 시간
        </span>
      </h2>
      {list.rows.length === 0 ? (
        <p className="note">
          {closed ? '아직 처리한 신고가 없습니다.' : '처리할 신고가 없습니다.'}
        </p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">번호</th>
                <th scope="col" className="text">
                  받은 시각
                </th>
                <th scope="col" className="text">
                  대상
                </th>
                <th scope="col" className="text">
                  사유
                </th>
                <th scope="col">신고당한 회원</th>
                <th scope="col">신고한 회원</th>
                {closed && (
                  <>
                    <th scope="col" className="text">
                      처리 시각
                    </th>
                    <th scope="col" className="text">
                      처리
                    </th>
                    <th scope="col" className="text">
                      처리한 관리자
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <Link to={`/reports/${row.id}`}>{row.id}</Link>
                  </th>
                  <td className="text">
                    {dateTime.format(new Date(row.createdAt))}
                  </td>
                  <td className="text">{SOURCE_LABELS[row.source]}</td>
                  <td className="text">{REPORT_REASON_LABELS[row.reason]}</td>
                  <td>{memberLabel(row.reportedId)}</td>
                  <td>{memberLabel(row.reporterId)}</td>
                  {closed && (
                    <>
                      <td className="text">
                        {row.closedAt &&
                          dateTime.format(new Date(row.closedAt))}
                      </td>
                      <td className="text">{outcomeLabel(row)}</td>
                      <td className="text">{row.closedBy}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        목록에는 신고한 닉네임과 글을 보이지 않습니다. 번호를 누르면 상세에서
        보고 처리합니다. 목록을 볼 때마다 화면에 보인 회원 번호가 접속기록에
        남습니다.
      </p>
      <Pager page={list.page} pageSize={list.pageSize} total={list.total} />
    </section>
  );
}
