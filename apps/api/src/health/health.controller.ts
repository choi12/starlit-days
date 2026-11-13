// DB 연결까지 확인하는 상태 확인 엔드포인트
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  HealthCheck,
  type HealthCheckResult,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  // 밖에 여는 주소라 상태만 돌려준다. 실패 내용은 terminus가 로그에 남긴다
  @Get()
  @HealthCheck()
  async check(): Promise<Pick<HealthCheckResult, 'status'>> {
    try {
      const { status } = await this.health.check([
        () => this.db.pingCheck('database').withTimeout(1000),
      ]);
      return { status };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        const { status } = error.getResponse() as HealthCheckResult;
        throw new ServiceUnavailableException({ status });
      }
      throw error;
    }
  }
}
