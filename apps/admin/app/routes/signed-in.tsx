// 로그인해야 들어가는 화면의 틀. 세션이 없거나 끝났으면 로그인 화면으로 보낸다
import { Form, Outlet, redirect } from 'react-router';
import { fetchMe } from '../api';
import type { Route } from './+types/signed-in';

export async function clientLoader() {
  const me = await fetchMe();
  if (!me) throw redirect('/login');
  return me;
}

export default function SignedIn({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <header>
        <p>{loaderData.name}님으로 로그인했습니다.</p>
        <Form method="post" action="/logout">
          <button type="submit">로그아웃</button>
        </Form>
      </header>
      <Outlet />
    </>
  );
}
