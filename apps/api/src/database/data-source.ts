// 마이그레이션 명령(typeorm CLI)이 읽는 DataSource. 빌드한 dist에서 실행한다
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { dbEnvSchema } from '../config/env.js';
import { mysqlOptions } from './mysql-options.js';

export default new DataSource({
  ...mysqlOptions(dbEnvSchema.parse(process.env)),
  entities: [join(import.meta.dirname, '..', '**', '*.entity.js')],
  migrations: [join(import.meta.dirname, 'migrations', '*.js')],
});
