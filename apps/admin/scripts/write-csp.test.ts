// write-csp.ts가 인라인 스크립트만 해시해 CSP 헤더 파일을 쓰는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('src가 없는 스크립트만 한 번씩 해시하고, 줄바꿈과 공백을 그대로 해시한다', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'write-csp-'));
  t.after(() => rmSync(dir, { recursive: true }));
  mkdirSync(join(dir, 'client'));
  writeFileSync(
    join(dir, 'client', 'index.html'),
    '<!DOCTYPE html><html><head><script type="module" src="/assets/a.js"></script></head><body>' +
      '<script>window.a = 1;</script>' +
      '<script type="module" async="">\n  import "/assets/b.js";\n  \nimport("/assets/c.js");\n</script>' +
      '<script>window.a = 1;</script></body></html>',
  );

  execFileSync(process.execPath, [
    join(import.meta.dirname, 'write-csp.ts'),
    dir,
  ]);

  // 해시는 openssl dgst -sha256 -binary | base64로 따로 계산한 값이다
  assert.equal(
    readFileSync(join(dir, 'csp.caddy'), 'utf8'),
    '# scripts/write-csp.ts가 빌드할 때 만든 파일이다\n' +
      `header Content-Security-Policy "default-src 'self'; ` +
      `script-src 'self' 'sha256-ShPZs6SyOIfeOg7tsGkUC0BIIQiM/4HlSLumBwNEK6k=' 'sha256-TQ/fx7AKCSfi677IueNLsK8dg//FwBunKO1wrvUxnlg='; ` +
      `object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"\n`,
  );
});
