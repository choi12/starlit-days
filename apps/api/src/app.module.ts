// 설정 검증, DB 연결, 요청 제한, 오류 응답, 상태 확인, 사전 신청, 방문 세기, 앱 회원·할 일·내 방·이웃 건물·소식·방명록·차단·친구·신고·체험 마을,
// 관리자 로그인·지표·명단·회원·신고·접속기록, 기한 지난 기록 정리를 묶는 루트 모듈
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAccessLogsModule } from './admin-access-logs/admin-access-logs.module.js';
import { AdminAuthModule } from './admin-auth/admin-auth.module.js';
import { AdminReportsModule } from './admin-reports/admin-reports.module.js';
import { AdminSignupsModule } from './admin-signups/admin-signups.module.js';
import { AdminStatsModule } from './admin-stats/admin-stats.module.js';
import { AdminUsersModule } from './admin-users/admin-users.module.js';
import { BlocksModule } from './blocks/blocks.module.js';
import { CleanupModule } from './cleanup/cleanup.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { DemoModule } from './demo/demo.module.js';
import { FriendsModule } from './friends/friends.module.js';
import { envSchema, type Env } from './config/env.js';
import { mysqlOptions } from './database/mysql-options.js';
import { GuestbookModule } from './guestbook/guestbook.module.js';
import { HealthModule } from './health/health.module.js';
import { NeighborsModule } from './neighbors/neighbors.module.js';
import { NewsModule } from './news/news.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { SignupsModule } from './signups/signups.module.js';
import { TodosModule } from './todos/todos.module.js';
import { UsersModule } from './users/users.module.js';
import { VisitsModule } from './visits/visits.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        ...mysqlOptions({
          DB_HOST: config.get('DB_HOST', { infer: true }),
          DB_PORT: config.get('DB_PORT', { infer: true }),
          DB_USER: config.get('DB_USER', { infer: true }),
          DB_PASSWORD: config.get('DB_PASSWORD', { infer: true }),
          DB_NAME: config.get('DB_NAME', { infer: true }),
          DB_TLS: config.get('DB_TLS', { infer: true }),
        }),
        autoLoadEntities: true,
      }),
    }),
    // 주소(핸들러)마다 IP 하나가 1분에 60번까지. 사전 신청·체험해 보기·관리자 등록과 로그인은 컨트롤러에서 줄인다.
    // 횟수는 서버 메모리에 세서 재시작하면 처음부터 센다(서버가 한 대라 충분하다)
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 60 }] }),
    HealthModule,
    SignupsModule,
    VisitsModule,
    UsersModule,
    TodosModule,
    RoomsModule,
    NeighborsModule,
    NewsModule,
    GuestbookModule,
    BlocksModule,
    FriendsModule,
    ReportsModule,
    DemoModule,
    AdminAuthModule,
    AdminStatsModule,
    AdminSignupsModule,
    AdminUsersModule,
    AdminReportsModule,
    AdminAccessLogsModule,
    CleanupModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
