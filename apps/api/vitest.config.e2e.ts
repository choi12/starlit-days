import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    // DB 값은 .env나 CI에서 받고, 신청 동작을 정하는 값은 테스트가 고정한다(.env보다 먼저 쓰인다)
    env: {
      SIGNUP_DEMO_ONLY: 'true',
      SITE_ORIGIN: 'https://site.example',
      ADMIN_ORIGIN: 'https://admin.example',
    },
  },
});
