// 관리자 화면의 경로 목록
import {
  index,
  layout,
  route,
  type RouteConfig,
} from '@react-router/dev/routes';

export default [
  layout('routes/signed-in.tsx', [
    layout('routes/screen-boundary.tsx', [
      index('routes/home.tsx'),
      route('signups', 'routes/signups.tsx'),
      route('users', 'routes/users.tsx'),
      route('users/:id', 'routes/user.tsx'),
      route('reports', 'routes/reports.tsx'),
      route('reports/:id', 'routes/report.tsx'),
      route('access-logs', 'routes/access-logs.tsx'),
    ]),
  ]),
  route('login', 'routes/login.tsx'),
  route('logout', 'routes/logout.tsx'),
  route('enroll', 'routes/enroll.tsx'),
] satisfies RouteConfig;
