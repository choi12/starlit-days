// 검증한 환경 변수로 MySQL 연결 옵션을 만든다. 앱과 마이그레이션 명령이 함께 쓴다
import { readFileSync } from 'node:fs';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';
import type { Env } from '../config/env.js';

export type DbEnv = Pick<
  Env,
  'DB_HOST' | 'DB_PORT' | 'DB_USER' | 'DB_PASSWORD' | 'DB_NAME' | 'DB_TLS'
>;

// AWS가 배포하는 서울 지역 RDS 루트 CA 묶음. nest build가 dist의 같은 위치로 복사한다
// (https://truststore.pki.rds.amazonaws.com/ap-northeast-2/ap-northeast-2-bundle.pem)
const rdsCaUrl = new URL('rds-ca-ap-northeast-2.pem', import.meta.url);

export function mysqlOptions(env: DbEnv): MysqlDataSourceOptions {
  return {
    type: 'mysql',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    // 서버 시간대와 상관없이 날짜를 UTC로 읽고 쓴다
    timezone: 'Z',
    // mysql2는 verifyIdentity를 켜지 않으면 인증서의 호스트 이름을 검사하지 않는다
    ...(env.DB_TLS && {
      ssl: { ca: readFileSync(rdsCaUrl, 'utf8'), verifyIdentity: true },
    }),
  };
}
