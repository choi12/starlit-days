// 로그인한 화면 틀 안의 각 화면을 감싸는 경로. 화면을 불러오거나 조치하다 실패하면 틀(메뉴)은 두고 그 자리에 오류를 보인다
import { Outlet } from 'react-router';

export default function ScreenBoundary() {
  return <Outlet />;
}

export function ErrorBoundary() {
  return (
    <main className="page">
      <h1>문제가 생겼습니다</h1>
      <p role="alert" className="error">
        잠시 뒤 다시 시도해 주세요. 메뉴에서 다른 화면으로 갈 수 있습니다.
      </p>
    </main>
  );
}
