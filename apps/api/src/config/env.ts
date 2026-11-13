// 서버가 켜질 때 환경 변수를 검증하는 스키마
import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

export const envSchema = z.object({
  PORT: port.default(3000),
  DB_HOST: z.string().min(1),
  DB_PORT: port.default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_NAME: z.string().min(1),
  // RDS에 붙을 때 켠다. RDS CA로 서버 인증서와 호스트 이름을 검증한다
  DB_TLS: z.stringbool().default(false),
});

export type Env = z.infer<typeof envSchema>;
