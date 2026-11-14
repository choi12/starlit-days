// 서버 명령이 관리자 등록 링크를 만든다. 처음 보는 이름이면 관리자도 만든다
import { randomBytes } from 'node:crypto';
import { type DataSource, LessThanOrEqual } from 'typeorm';
import { Admin } from './admin.entity.js';
import { AdminEnrollment } from './admin-enrollment.entity.js';
import { hashToken, newToken } from '../common/tokens.js';

// 링크는 15분 동안 한 번만 쓸 수 있다
export const ENROLLMENT_TTL_MS = 15 * 60_000;

// 링크에 넣을 토큰을 돌려준다. DB에는 그 해시만 둔다
export async function createEnrollment(
  dataSource: DataSource,
  name: string,
  replacePasskeys: boolean,
): Promise<string> {
  const token = newToken();
  const now = Date.now();
  await dataSource.transaction(async (manager) => {
    let admin = await manager.findOneBy(Admin, { name });
    if (!admin) {
      admin = await manager.save(
        manager.create(Admin, {
          name,
          webauthnUserId: randomBytes(64).toString('base64url'),
          createdAt: new Date(now),
        }),
      );
    }
    await manager.delete(AdminEnrollment, {
      expiresAt: LessThanOrEqual(new Date(now)),
    });
    await manager.insert(AdminEnrollment, {
      tokenHash: hashToken(token),
      adminId: admin.id,
      replacePasskeys,
      challenge: null,
      expiresAt: new Date(now + ENROLLMENT_TTL_MS),
    });
  });
  return token;
}
