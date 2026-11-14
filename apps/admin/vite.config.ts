import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [reactRouter()],
  server: {
    // 운영의 앞단 Caddy처럼 /api를 떼고 로컬 api로 넘긴다. 같은 출처라 세션 쿠키가 붙는다
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
