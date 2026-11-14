// 관리자 첫 화면. 기간을 골라 채널별 세션·신청·전환율을 보고, 채널별 배포 링크를 만든다
import { CHANNEL_LABELS } from '@starlit-days/shared';
import { Form, Link, redirect } from 'react-router';
import { ApiError, type ChannelStats, errorMessage, fetchStats } from '../api';
import { ChannelLinks } from '../channel-links';
import type { Route } from './+types/home';

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  try {
    const stats = await fetchStats(from, to);
    if (!stats) throw redirect('/login');
    return { from, to, stats, error: null };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 400) {
      return { from, to, stats: null, error: errorMessage(caught) };
    }
    throw caught;
  }
}

const count = new Intl.NumberFormat('ko-KR');
const percent = new Intl.NumberFormat('ko-KR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

// 전환율은 신청 ÷ 세션. 세션이 0이면 계산하지 않는다
function rate(signups: number, sessions: number): string {
  return sessions === 0 ? '–' : percent.format(signups / sessions);
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { from, to, stats, error } = loaderData;
  const period =
    from || to ? `${from || '처음'} ~ ${to || '지금'}` : '전체 기간';

  return (
    <main className="page">
      <h1>채널 지표</h1>

      <Form method="get" className="period" key={`${from}~${to}`}>
        <label>
          시작 날짜
          <input type="date" name="from" defaultValue={from} />
        </label>
        <span aria-hidden="true">~</span>
        <label>
          끝 날짜
          <input type="date" name="to" defaultValue={to} />
        </label>
        <button type="submit">보기</button>
        <Link to="/" className="button-quiet">
          전체 기간
        </Link>
      </Form>

      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        stats && <StatsTable stats={stats} period={period} />
      )}

      {stats && <ChannelLinks siteOrigin={stats.siteOrigin} />}
    </main>
  );
}

function StatsTable({
  stats,
  period,
}: {
  stats: ChannelStats;
  period: string;
}) {
  const total = stats.channels.reduce(
    (sum, row) => ({
      sessions: sum.sessions + row.sessions,
      signups: sum.signups + row.signups,
    }),
    { sessions: 0, signups: 0 },
  );

  return (
    <section aria-labelledby="stats-title">
      <h2 id="stats-title">
        채널별 세션·신청 <span className="caption">{period} · 한국 시간</span>
      </h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">채널</th>
              <th scope="col">세션</th>
              <th scope="col">신청</th>
              <th scope="col">전환율</th>
            </tr>
          </thead>
          <tbody>
            {stats.channels.map((row) => (
              <tr key={row.channel}>
                <th scope="row">{CHANNEL_LABELS[row.channel]}</th>
                <td>{count.format(row.sessions)}</td>
                <td>{count.format(row.signups)}</td>
                <td>{rate(row.signups, row.sessions)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">합계</th>
              <td>{count.format(total.sessions)}</td>
              <td>{count.format(total.signups)}</td>
              <td>{rate(total.signups, total.sessions)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="note">
        세션은 소개 사이트가 브라우저 탭에서 처음 열린 횟수이고, 전환율은 신청 ÷
        세션입니다. 「직접」은 utm_source 없이, 「기타」는 목록에 없는
        utm_source로 들어온 것입니다. 사이트 데이터를 막은 브라우저는 세션을
        세지 않지만 신청은 들어와서, 전환율이 실제보다 높게 나올 수 있습니다.
      </p>

      {stats.otherSources.length > 0 && <OtherSources stats={stats} />}
    </section>
  );
}

function OtherSources({ stats }: { stats: ChannelStats }) {
  const hidden = stats.otherSourceCount - stats.otherSources.length;
  return (
    <details className="others">
      <summary>
        「기타」로 묶인 utm_source 값 {stats.otherSourceCount}개
      </summary>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">utm_source</th>
              <th scope="col">세션</th>
              <th scope="col">신청</th>
            </tr>
          </thead>
          <tbody>
            {stats.otherSources.map((row) => (
              <tr key={row.source}>
                <th scope="row">
                  <code>{row.source}</code>
                </th>
                <td>{count.format(row.sessions)}</td>
                <td>{count.format(row.signups)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <p className="note">
          많은 순으로 앞의 것만 보여 줍니다. 외 {hidden}개.
        </p>
      )}
    </details>
  );
}
