// 오류 응답이 모두 { error } 모양인지, DB 오류의 로그에 값이 든 SQL·매개변수·메시지 없이 코드와 번호만 남는지 DB 없이 확인하는 단위 테스트
import {
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import { QueryFailedError } from 'typeorm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ApiExceptionFilter } from './api-exception.filter.js';

const EMAIL = 'someone@example.com';

// mysql2가 주는 고유 키 오류처럼 메시지와 sql에 값이 있다
function duplicateEntry(): QueryFailedError {
  const driverError = Object.assign(
    new Error(`Duplicate entry '${EMAIL}' for key 'signups.email'`),
    {
      code: 'ER_DUP_ENTRY',
      errno: 1062,
      sqlState: '23000',
      sqlMessage: `Duplicate entry '${EMAIL}' for key 'signups.email'`,
      sql: `INSERT INTO signups (email) VALUES ('${EMAIL}')`,
    },
  );
  return new QueryFailedError(
    'INSERT INTO signups (email) VALUES (?)',
    [EMAIL],
    driverError,
  );
}

@Controller()
class TestController {
  @Get('own')
  own(): never {
    throw new NotFoundException({ error: 'not-found' });
  }

  @Post('echo')
  echo(@Body() body: unknown): unknown {
    return body;
  }

  @Get('limited')
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  limited(): object {
    return {};
  }

  @Get('db')
  db(): never {
    throw duplicateEntry();
  }

  @Get('bug')
  bug(): never {
    throw new TypeError('x is not a function');
  }
}

describe('ApiExceptionFilter', () => {
  let app: NestNodeApplication;
  const logged = vi.spyOn(Logger.prototype, 'error');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 60 }] }),
      ],
      controllers: [TestController],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: ApiExceptionFilter },
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(
      new NodeAdapter(),
      { logger: false },
    );
    await app.init();
  });

  beforeEach(() => {
    logged.mockClear();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('코드가 던진 오류는 그 모양 그대로 주고 로그에 남기지 않는다', async () => {
    const res = await app.inject({ method: 'GET', url: '/own' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not-found' });
    expect(logged).not.toHaveBeenCalled();
  });

  it('없는 주소, 잘못된 JSON, 요청 제한은 상태 이름을 줄인 코드다', async () => {
    const missing = await app.inject({ method: 'GET', url: '/nowhere' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'not-found' });

    const broken = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"a":',
    });
    expect(broken.statusCode).toBe(400);
    expect(broken.json()).toEqual({ error: 'bad-request' });

    expect(
      (await app.inject({ method: 'GET', url: '/limited' })).statusCode,
    ).toBe(200);
    const limited = await app.inject({ method: 'GET', url: '/limited' });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({ error: 'too-many-requests' });
    expect(logged).not.toHaveBeenCalled();
  });

  it('DB 오류는 500이고 로그에는 코드와 번호만 남는다', async () => {
    const res = await app.inject({ method: 'GET', url: '/db' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'internal-server-error' });
    expect(logged.mock.calls).toEqual([['DB 오류 ER_DUP_ENTRY (errno 1062)']]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(EMAIL);
  });

  it('그 밖의 알 수 없는 오류는 500이고 로그에 스택을 남긴다', async () => {
    const res = await app.inject({ method: 'GET', url: '/bug' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'internal-server-error' });
    expect(logged).toHaveBeenCalledOnce();
    expect(String(logged.mock.calls[0][0])).toMatch(
      /^TypeError: x is not a function\n\s+at /,
    );
  });
});
