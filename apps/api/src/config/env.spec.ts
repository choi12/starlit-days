// 환경 변수 스키마의 기본값·형 변환·거절을 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { envSchema } from './env.js';

const db = {
  DB_HOST: '127.0.0.1',
  DB_USER: 'starlit',
  DB_PASSWORD: 'secret',
  DB_NAME: 'starlit_days',
};

describe('envSchema', () => {
  it('포트를 숫자로 바꾸고, 없으면 기본값을 쓴다', () => {
    expect(envSchema.parse({ ...db, DB_PORT: '3307' })).toMatchObject({
      PORT: 3000,
      DB_PORT: 3307,
    });
  });

  it('DB_TLS는 없으면 끄고, true·false 글자를 불리언으로 바꾸고, 그 밖의 값은 거절한다', () => {
    expect(envSchema.parse(db).DB_TLS).toBe(false);
    expect(envSchema.parse({ ...db, DB_TLS: 'true' }).DB_TLS).toBe(true);
    expect(envSchema.parse({ ...db, DB_TLS: 'false' }).DB_TLS).toBe(false);
    expect(envSchema.safeParse({ ...db, DB_TLS: 'on-rds' }).success).toBe(
      false,
    );
  });

  it('DB 접속 값이 빠지면 거절한다', () => {
    expect(envSchema.safeParse({ ...db, DB_PASSWORD: undefined }).success).toBe(
      false,
    );
  });

  it('숫자가 아니거나 범위를 벗어난 포트는 거절한다', () => {
    expect(envSchema.safeParse({ ...db, PORT: 'abc' }).success).toBe(false);
    expect(envSchema.safeParse({ ...db, DB_PORT: '70000' }).success).toBe(
      false,
    );
  });
});
