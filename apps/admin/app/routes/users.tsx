// 앱 회원 목록과 전체 회원 수. 최근 가입부터 닉네임·동의한 이용 규칙 판·정지와 함께 보이고, 구글 계정 번호는 서버가 빼고 준다.
// 번호를 누르면 회원 상세(정지·계정 삭제)로 간다
import { Link, redirect } from 'react-router';
import type { Page, UserListRow } from '@starlit-days/shared';
import { ApiError, errorMessage, fetchUsers } from '../api';
import { count, dateTime } from '../format';
import { Pager } from '../pager';
import type { Route } from './+types/users';

const PROVIDER_LABELS: Record<UserListRow['providers'][number], string> = {
  google: '구글',
};

// 회원 상세에서 계정을 지우면 ?deleted=번호로 돌아온다
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const deleted = params.get('deleted');
  try {
    const list = await fetchUsers(params.get('page') ?? '');
    if (!list) throw redirect('/login');
    return { list, deleted, error: null };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 400) {
      return { list: null, deleted, error: errorMessage(caught) };
    }
    throw caught;
  }
}

export default function Users({ loaderData }: Route.ComponentProps) {
  const { list, deleted, error } = loaderData;
  return (
    <main className="page">
      <h1>회원</h1>
      {deleted && (
        <p className="status" role="status">
          {deleted}번 회원의 계정을 지웠습니다.
        </p>
      )}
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

function ListSection({ list }: { list: Page<UserListRow> }) {
  return (
    <section aria-labelledby="list-title">
      <h2 id="list-title">
        최근 가입{' '}
        <span className="caption">
          모두 {count.format(list.total)}명 · 한국 시간
        </span>
      </h2>
      {list.rows.length === 0 ? (
        <p className="note">아직 회원이 없습니다.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">번호</th>
                <th scope="col" className="text">
                  닉네임
                </th>
                <th scope="col" className="text">
                  가입 시각
                </th>
                <th scope="col" className="text">
                  마지막 로그인
                </th>
                <th scope="col" className="text">
                  로그인 수단
                </th>
                <th scope="col" className="text">
                  이용 규칙
                </th>
                <th scope="col" className="text">
                  정지
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <Link to={`/users/${row.id}`}>{row.id}</Link>
                  </th>
                  <td className="text">{row.nickname ?? '–'}</td>
                  <td className="text">
                    {dateTime.format(new Date(row.createdAt))}
                  </td>
                  <td className="text">
                    {dateTime.format(new Date(row.lastLoginAt))}
                  </td>
                  <td className="text">
                    {row.providers
                      .map((provider) => PROVIDER_LABELS[provider])
                      .join(', ')}
                  </td>
                  <td className="text">{row.rulesVersion ?? '–'}</td>
                  <td className="text">
                    {row.suspendedUntil
                      ? `${dateTime.format(new Date(row.suspendedUntil))}까지`
                      : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        마지막 로그인은 앱이 새 세션을 받은 때입니다(가입, 로그인, 30일마다 다시
        로그인). 이용 규칙은 회원이 가장 늦게 동의한 판입니다. 번호를 누르면
        정지·계정 삭제를 하는 회원 화면으로 갑니다. 목록을 볼 때마다 화면에 보인
        회원 번호가 접속기록에 남습니다.
      </p>
      <Pager page={list.page} pageSize={list.pageSize} total={list.total} />
    </section>
  );
}
