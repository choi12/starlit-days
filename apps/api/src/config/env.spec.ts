// 환경 변수 스키마의 기본값·형 변환·거절을 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import { dbEnvSchema, enrollEnvSchema, envSchema } from './env.js';

const db = {
  DB_HOST: '127.0.0.1',
  DB_USER: 'starlit',
  DB_PASSWORD: 'secret',
  DB_NAME: 'starlit_days',
};

const app = {
  ...db,
  SIGNUP_DEMO_ONLY: 'true',
  SITE_ORIGIN: 'https://starlitdays.com',
  ADMIN_ORIGIN: 'https://admin.starlitdays.com',
  GOOGLE_WEB_CLIENT_ID: '123-abc.apps.googleusercontent.com',
};

describe('envSchema', () => {
  it('포트를 숫자로 바꾸고, 없으면 기본값을 쓴다', () => {
    expect(envSchema.parse({ ...app, DB_PORT: '3307' })).toMatchObject({
      PORT: 3000,
      DB_PORT: 3307,
    });
  });

  it('DB_TLS는 없으면 끄고, true·false 글자를 불리언으로 바꾸고, 그 밖의 값은 거절한다', () => {
    expect(envSchema.parse(app).DB_TLS).toBe(false);
    expect(envSchema.parse({ ...app, DB_TLS: 'true' }).DB_TLS).toBe(true);
    expect(envSchema.parse({ ...app, DB_TLS: 'false' }).DB_TLS).toBe(false);
    expect(envSchema.safeParse({ ...app, DB_TLS: 'on-rds' }).success).toBe(
      false,
    );
  });

  it('DB 접속 값이 빠지면 거절한다', () => {
    expect(
      envSchema.safeParse({ ...app, DB_PASSWORD: undefined }).success,
    ).toBe(false);
  });

  it('숫자가 아니거나 범위를 벗어난 포트는 거절한다', () => {
    expect(envSchema.safeParse({ ...app, PORT: 'abc' }).success).toBe(false);
    expect(envSchema.safeParse({ ...app, DB_PORT: '70000' }).success).toBe(
      false,
    );
  });

  it('SIGNUP_DEMO_ONLY는 기본값이 없어서 빠지면 거절한다', () => {
    expect(envSchema.parse(app).SIGNUP_DEMO_ONLY).toBe(true);
    expect(
      envSchema.parse({ ...app, SIGNUP_DEMO_ONLY: 'false' }).SIGNUP_DEMO_ONLY,
    ).toBe(false);
    expect(
      envSchema.safeParse({ ...app, SIGNUP_DEMO_ONLY: undefined }).success,
    ).toBe(false);
  });

  it('SITE_ORIGIN은 http·https 출처만 받고, 끝의 /나 경로가 붙으면 거절한다', () => {
    expect(
      envSchema.parse({ ...app, SITE_ORIGIN: 'http://localhost:8788' })
        .SITE_ORIGIN,
    ).toBe('http://localhost:8788');
    for (const SITE_ORIGIN of [
      undefined,
      'https://starlitdays.com/',
      'https://starlitdays.com/signup',
      'starlitdays.com',
      'ftp://starlitdays.com',
    ]) {
      expect(envSchema.safeParse({ ...app, SITE_ORIGIN }).success).toBe(false);
    }
  });

  it('ADMIN_ORIGIN은 기본값이 없고 출처만 받는다', () => {
    expect(envSchema.parse(app).ADMIN_ORIGIN).toBe(
      'https://admin.starlitdays.com',
    );
    for (const ADMIN_ORIGIN of [undefined, 'https://admin.starlitdays.com/']) {
      expect(envSchema.safeParse({ ...app, ADMIN_ORIGIN }).success).toBe(false);
    }
  });

  it('GOOGLE_WEB_CLIENT_ID는 기본값이 없고 구글 클라이언트 ID 모양만 받는다', () => {
    for (const GOOGLE_WEB_CLIENT_ID of [
      undefined,
      '',
      '123-abc',
      'com.googleusercontent.apps.123-abc',
      '123-abc.apps.googleusercontent.com.evil.example',
    ]) {
      expect(
        envSchema.safeParse({ ...app, GOOGLE_WEB_CLIENT_ID }).success,
      ).toBe(false);
    }
  });
});

describe('enrollEnvSchema', () => {
  it('등록 링크 명령은 DB 값과 ADMIN_ORIGIN만으로 통과한다', () => {
    expect(
      enrollEnvSchema.parse({ ...db, ADMIN_ORIGIN: 'http://localhost:5173' })
        .ADMIN_ORIGIN,
    ).toBe('http://localhost:5173');
    expect(enrollEnvSchema.safeParse(db).success).toBe(false);
  });
});

describe('dbEnvSchema', () => {
  it('마이그레이션 명령은 앱 설정 없이 DB 값만으로 통과한다', () => {
    expect(dbEnvSchema.parse(db)).toEqual({
      ...db,
      DB_PORT: 3306,
      DB_TLS: false,
    });
  });
});
