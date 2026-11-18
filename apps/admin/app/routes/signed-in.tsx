// 로그인해야 들어가는 화면의 틀(머리글, 메뉴, 시연 띠). 세션이 없거나 끝났으면 로그인 화면으로 보낸다
import { Form, NavLink, Outlet, redirect } from 'react-router';
import { fetchMe } from '../api';
import type { Route } from './+types/signed-in';

export async function clientLoader() {
  const me = await fetchMe();
  if (!me) throw redirect('/login');
  return me;
}

export default function SignedIn({ loaderData }: Route.ComponentProps) {
  return (
    <div className="shell">
      <header className="topbar">
        <p className="brand">Starlit Days 관리자</p>
        <nav className="nav" aria-label="관리 메뉴">
          <NavLink to="/" end>
            채널 지표
          </NavLink>
          <NavLink to="/signups">신청 명단</NavLink>
          <NavLink to="/users">회원</NavLink>
          <NavLink to="/reports">신고</NavLink>
          <NavLink to="/access-logs">접속기록</NavLink>
        </nav>
        <div className="account">
          <span>{loaderData.name}</span>
          <Form method="post" action="/logout">
            <button type="submit" className="button-quiet">
              로그아웃
            </button>
          </Form>
        </div>
      </header>
      {loaderData.demo && (
        <p className="demo-banner">
          <strong>시연 모드</strong> 사전 신청을 예시 주소(example.com 등)로만
          받습니다. 신청 수와 명단은 시연으로 넣은 데이터입니다.
        </p>
      )}
      <Outlet />
    </div>
  );
}
