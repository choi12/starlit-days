// api 서버를 Node 어댑터로 띄운다
import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { nodeAdapterOptions, setupApp } from './app-setup.js';
import { AppModule } from './app.module.js';
import { CleanupService } from './cleanup/cleanup.service.js';
import type { Env } from './config/env.js';

const app = await NestFactory.create<NestNodeApplication>(
  AppModule,
  new NodeAdapter(nodeAdapterOptions),
  {
    // 운영(이미지의 NODE_ENV=production)에서는 한 줄짜리 JSON으로 남겨 로그 도구가 칸별로 읽게 한다
    logger: new ConsoleLogger({
      json: process.env.NODE_ENV === 'production',
    }),
  },
);
setupApp(app);
// 종료 신호를 받으면 DB 연결을 닫고 끝낸다
app.enableShutdownHooks();

const config = app.get<ConfigService<Env, true>>(ConfigService);
await app.listen(config.get('PORT', { infer: true }));
// 기한이 지난 기록을 켤 때 한 번, 그 뒤 한 시간마다 지운다
app.get(CleanupService).start();
