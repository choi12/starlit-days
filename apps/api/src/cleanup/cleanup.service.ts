// api가 켜져 있는 동안 한 시간마다 기한이 지난 기록(끝난 세션, 1년 지난 신고·정지 기록과 다시 가입 막기, 30일 지난 방문 기록·방명록 글,
// 7일 지난 체험 마을, 신청한 지 24시간 지난 취소한 친구 신청)을 지운다. 요청과 따로 돌아서 정리가 실패해도 다른 응답에 닿지 않는다
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { describeError } from '../common/mysql-errors.js';
import { DemoService } from '../demo/demo.service.js';
import { FriendsService } from '../friends/friends.service.js';
import { NewsService } from '../news/news.service.js';
import { purgeExpiredRecords } from '../users/account-records.js';
import { UserSessionsService } from '../users/user-sessions.service.js';

export const CLEANUP_INTERVAL_MS = 60 * 60_000;

@Injectable()
export class CleanupService implements OnModuleDestroy {
  private readonly logger = new Logger(CleanupService.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;

  constructor(
    private readonly dataSource: DataSource,
    private readonly sessions: UserSessionsService,
    private readonly news: NewsService,
    private readonly demo: DemoService,
    private readonly friends: FriendsService,
  ) {}

  // main.ts가 서버를 띄운 뒤 부른다. 켤 때 한 번, 그 뒤 한 시간마다 돈다(e2e는 run을 직접 부른다).
  // 서버가 한 대라 정리가 겹치지 않는다. 앞 정리가 끝나지 않았으면 그 차례는 건너뛴다
  start(): void {
    const tick = () => {
      this.running ??= this.run(new Date()).finally(() => {
        this.running = undefined;
      });
    };
    tick();
    this.timer = setInterval(tick, CLEANUP_INTERVAL_MS).unref();
  }

  // 종료할 때 DB 연결을 닫기 전에 도는 정리를 기다린다
  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  // 하나가 실패해도 나머지를 지운다. 실패는 로그에만 남기고 다음 차례에 다시 지운다
  async run(now: Date): Promise<void> {
    const steps: [string, () => Promise<void>][] = [
      ['끝난 세션', () => this.sessions.deleteExpired(now)],
      [
        '신고·정지 기록·다시 가입 막기',
        () => purgeExpiredRecords(this.dataSource.manager, now),
      ],
      ['방문 기록·방명록 글', () => this.news.purge(now)],
      ['체험 마을', () => this.demo.purge(now)],
      ['취소한 친구 신청', () => this.friends.purge(now)],
    ];
    for (const [name, step] of steps) {
      try {
        await step();
      } catch (error) {
        this.logger.error(`${name} 정리 실패: ${describeError(error)}`);
      }
    }
  }
}
