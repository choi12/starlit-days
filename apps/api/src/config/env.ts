// 서버가 켜질 때 환경 변수를 검증하는 스키마
import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

// 마이그레이션 명령은 DB 값만 쓴다. 배포의 마이그레이션 컨테이너도 이 값만 받는다
export const dbEnvSchema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: port.default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_NAME: z.string().min(1),
  // RDS에 붙을 때 켠다. RDS CA로 서버 인증서와 호스트 이름을 검증한다
  DB_TLS: z.stringbool().default(false),
});

export const envSchema = dbEnvSchema.extend({
  PORT: port.default(3000),
  // 공개 시연에서 켠다. 예약 도메인(example.com 등) 주소만 받는다.
  // 값을 빠뜨려 실제 주소를 받는 일이 없도록 기본값을 두지 않는다
  SIGNUP_DEMO_ONLY: z.stringbool(),
  // 신청을 보내는 소개 사이트의 출처(CORS). 끝의 /나 경로가 있으면 브라우저 Origin과 맞지 않는다
  SITE_ORIGIN: z
    .url({ protocol: /^https?$/ })
    // Zod는 앞의 url 검사가 실패해도 이 검사를 돌리므로, 주소가 아니면 던지지 않는 URL.parse를 쓴다
    .refine((value) => URL.parse(value)?.origin === value, {
      message: '출처만 적는다(예: https://starlitdays.com)',
    }),
});

export type Env = z.infer<typeof envSchema>;
