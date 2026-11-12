// 검증한 환경 변수로 MySQL 연결 옵션을 만든다. 앱과 마이그레이션 명령이 함께 쓴다
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';
import type { Env } from '../config/env.js';

export type DbEnv = Pick<
  Env,
  'DB_HOST' | 'DB_PORT' | 'DB_USER' | 'DB_PASSWORD' | 'DB_NAME'
>;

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
  };
}
