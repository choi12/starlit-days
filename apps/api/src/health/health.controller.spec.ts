// 상태 확인 응답이 내부 오류 내용 없이 상태만 담는지 DB 없이 확인하는 단위 테스트
import { ServiceUnavailableException } from '@nestjs/common';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import {
  type HealthCheckResult,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let app: NestNodeApplication | undefined;

  async function createApp(check: () => Promise<HealthCheckResult>) {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthCheckService, useValue: { check } },
        { provide: TypeOrmHealthIndicator, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(
      new NodeAdapter(),
    );
    await app.init();
    return app;
  }

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('정상이면 200과 상태만 돌려준다', async () => {
    const server = await createApp(async () => ({
      status: 'ok',
      info: { database: { status: 'up' } },
      error: {},
      details: { database: { status: 'up' } },
    }));

    const res = await server.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('DB에 닿지 않으면 503과 상태만 돌려주고 오류 내용은 담지 않는다', async () => {
    const down = {
      database: {
        status: 'down',
        message: 'connect ECONNREFUSED 10.0.0.12:3306',
      },
    } as const;
    const server = await createApp(async () => {
      throw new ServiceUnavailableException({
        status: 'error',
        info: {},
        error: down,
        details: down,
      } satisfies HealthCheckResult);
    });

    const res = await server.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'error' });
  });
});
