import { defineConfig } from 'vitest/config';

// React Router Vite 플러그인(vite.config.ts)은 빌드용이라 테스트에서는 쓰지 않는다
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
  },
});
