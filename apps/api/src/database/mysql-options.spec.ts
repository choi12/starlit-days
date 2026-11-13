// DB_TLS에 따라 MySQL 연결 옵션의 TLS 설정이 바뀌는지 확인하는 단위 테스트
import { X509Certificate } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { mysqlOptions, type DbEnv } from './mysql-options.js';

const env: DbEnv = {
  DB_HOST: '127.0.0.1',
  DB_PORT: 3306,
  DB_USER: 'starlit',
  DB_PASSWORD: 'secret',
  DB_NAME: 'starlit_days',
  DB_TLS: false,
};

describe('mysqlOptions', () => {
  it('DB_TLS가 꺼져 있으면 TLS 설정을 넣지 않는다', () => {
    expect(mysqlOptions(env).ssl).toBeUndefined();
  });

  it('DB_TLS가 켜져 있으면 서울 RDS 루트 CA로 인증서와 호스트 이름을 검증한다', () => {
    const { ssl } = mysqlOptions({ ...env, DB_TLS: true }) as {
      ssl: { ca: string; verifyIdentity: boolean };
    };
    expect(ssl.verifyIdentity).toBe(true);
    const pems = ssl.ca.match(
      /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g,
    );
    expect(pems?.map((pem) => new X509Certificate(pem).subject)).toContainEqual(
      expect.stringContaining(
        'CN=Amazon RDS ap-northeast-2 Root CA RSA2048 G1',
      ),
    );
  });
});
