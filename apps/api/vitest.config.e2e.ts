import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    // 파일들이 같은 DB 표를 비우고 채워서(관리자 지표는 방문·신청·관리자 표를 모두 쓴다) 한 파일씩 돌린다
    fileParallelism: false,
    // DB 값은 .env나 CI에서 받고, 신청 동작을 정하는 값은 테스트가 고정한다(.env보다 먼저 쓰인다)
    env: {
      SIGNUP_DEMO_ONLY: 'true',
      SITE_ORIGIN: 'https://site.example',
      ADMIN_ORIGIN: 'https://admin.example',
      GOOGLE_WEB_CLIENT_ID: '100-webclient.apps.googleusercontent.com',
    },
  },
});
