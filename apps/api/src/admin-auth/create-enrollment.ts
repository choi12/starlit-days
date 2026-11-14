// 관리자 패스키 등록 링크를 만드는 서버 명령. 처음 등록, 예비 패스키 더하기, 잃은 패스키 바꾸기(--replace)에 쓴다
import { parseArgs } from 'node:util';
import { enrollEnvSchema } from '../config/env.js';
import dataSource from '../database/data-source.js';
import { createEnrollment, ENROLLMENT_TTL_MS } from './enrollments.js';

const usage =
  '사용법: node dist/admin-auth/create-enrollment.js <관리자 이름> [--replace]';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { replace: { type: 'boolean', default: false } },
});
const name = positionals[0]?.trim();
if (positionals.length !== 1 || !name || name.length > 64) {
  console.error(usage);
  process.exit(2);
}
const { ADMIN_ORIGIN } = enrollEnvSchema.parse(process.env);

await dataSource.initialize();
try {
  const token = await createEnrollment(dataSource, name, values.replace);
  // 토큰은 # 뒤에 둔다. 조각(fragment)은 서버로 가지 않아 접속 기록과 Referer에 남지 않는다
  console.log(`${ADMIN_ORIGIN}/enroll#${token}`);
  console.log(
    `${ENROLLMENT_TTL_MS / 60_000}분 동안 한 번 쓸 수 있습니다.` +
      (values.replace
        ? ' 등록하면 이 관리자의 다른 패스키와 세션을 모두 지웁니다.'
        : ''),
  );
} finally {
  await dataSource.destroy();
}
