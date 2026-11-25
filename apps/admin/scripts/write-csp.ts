// 빌드한 index.html의 인라인 스크립트 해시로 CSP 헤더를 만들어 관리자 이미지의 Caddy가 읽을 파일로 쓴다
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// react-router build의 출력 폴더. 테스트는 임시 폴더를 넘긴다
const buildDir = process.argv[2] ?? 'build';
const html = readFileSync(join(buildDir, 'client', 'index.html'), 'utf8');

// SPA 모드의 index.html은 정적 파일이라 요청마다 nonce를 넣을 수 없다. React Router가 넣는 인라인 스크립트는
// 내용에 빌드마다 바뀌는 파일 이름이 있어서 빌드할 때마다 해시를 다시 계산한다.
// 브라우저는 <script>와 </script> 사이 글자를 그대로 해시하므로 공백과 줄바꿈도 그대로 둔다
const scriptSources = new Set(["'self'"]);
for (const [, attributes, body] of html.matchAll(
  /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
)) {
  if (/(?:^|\s)src\s*=/i.test(attributes)) continue;
  const hash = createHash('sha256').update(body).digest('base64');
  scriptSources.add(`'sha256-${hash}'`);
}

const policy = [
  // 화면 파일과 api(/api/*)가 모두 동일 출처에 있다
  "default-src 'self'",
  `script-src ${[...scriptSources].join(' ')}`,
  "object-src 'none'",
  "base-uri 'none'",
  // 다른 사이트가 관리자 화면을 iframe에 넣어 클릭을 가로채지 못하게 한다. <meta>로 주면 무시되는 지시어라 헤더로 준다
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

writeFileSync(
  join(buildDir, 'csp.caddy'),
  `# scripts/write-csp.ts가 빌드할 때 만든 파일이다\nheader Content-Security-Policy "${policy}"\n`,
);
