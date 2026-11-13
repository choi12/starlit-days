import type { Config } from '@react-router/dev/config';

export default {
  // SPA 모드. 빌드할 때 루트 경로만 렌더링해 index.html을 만들고, 운영에서는 서버 렌더링을 하지 않는다
  ssr: false,
} satisfies Config;
