// 관리자 화면의 HTML 뼈대와 첫 로딩 화면, 오류 화면
import type { ReactNode } from 'react';
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from 'react-router';

import type { Route } from './+types/root';
import './app.css';

export const meta: Route.MetaFunction = () => [
  { title: 'Starlit Days 관리자' },
];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

// 빌드할 때 index.html에 들어가서, 스크립트를 받아 화면을 띄우기 전까지 보인다
export function HydrateFallback() {
  return <p className="loading">불러오는 중…</p>;
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="auth">
      <h1>{notFound ? '페이지를 찾을 수 없습니다' : '문제가 생겼습니다'}</h1>
      <p>
        {notFound
          ? '주소를 다시 확인해 주세요.'
          : '잠시 뒤 다시 시도해 주세요.'}
      </p>
    </main>
  );
}
