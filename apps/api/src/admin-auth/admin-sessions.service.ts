// 관리자 세션을 만들고, 시간 제한을 확인하고, 끝낸다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Admin } from './admin.entity.js';
import { AdminSession } from './admin-session.entity.js';
import { hashToken, newToken } from '../common/tokens.js';

// 명단(개인정보)을 다루어 NIST SP 800-63B-4 AAL3 권고(쉬는 시간 15분 이하, 전체 12시간 이하)에 맞췄다
export const SESSION_IDLE_MS = 15 * 60_000;
export const SESSION_ABSOLUTE_MS = 8 * 60 * 60_000;
// 요청마다 DB에 쓰지 않게 마지막 사용 시각은 1분이 지났을 때만 고친다. 그래서 쉬는 시간 제한은 최대 1분 일찍 걸린다
const TOUCH_INTERVAL_MS = 60_000;

export type SessionAdmin = Pick<Admin, 'id' | 'name'>;

export function isSessionExpired(
  session: Pick<AdminSession, 'createdAt' | 'lastSeenAt'>,
  now: number,
): boolean {
  return (
    now - session.lastSeenAt.getTime() >= SESSION_IDLE_MS ||
    now - session.createdAt.getTime() >= SESSION_ABSOLUTE_MS
  );
}

@Injectable()
export class AdminSessionsService {
  constructor(
    @InjectRepository(AdminSession)
    private readonly sessions: Repository<AdminSession>,
  ) {}

  // 새 세션을 만들고 쿠키에 줄 토큰을 돌려준다. 이때 만료된 세션도 지운다
  async create(adminId: number): Promise<string> {
    const token = newToken();
    const now = Date.now();
    await this.sessions.insert({
      tokenHash: hashToken(token),
      adminId,
      createdAt: new Date(now),
      lastSeenAt: new Date(now),
    });
    await this.sessions
      .createQueryBuilder()
      .delete()
      .where('last_seen_at <= :idle OR created_at <= :absolute', {
        idle: new Date(now - SESSION_IDLE_MS),
        absolute: new Date(now - SESSION_ABSOLUTE_MS),
      })
      .execute();
    return token;
  }

  // 살아 있는 세션이면 관리자를 돌려주고 쉬는 시간을 다시 센다. 만료됐으면 지우고 null
  async findActive(token: string): Promise<SessionAdmin | null> {
    const tokenHash = hashToken(token);
    const session = await this.sessions.findOne({
      where: { tokenHash },
      relations: { admin: true },
    });
    if (!session?.admin) return null;
    const now = Date.now();
    if (isSessionExpired(session, now)) {
      await this.sessions.delete({ tokenHash });
      return null;
    }
    if (now - session.lastSeenAt.getTime() >= TOUCH_INTERVAL_MS) {
      await this.sessions.update({ tokenHash }, { lastSeenAt: new Date(now) });
    }
    return { id: session.admin.id, name: session.admin.name };
  }

  async revoke(token: string): Promise<void> {
    await this.sessions.delete({ tokenHash: hashToken(token) });
  }
}
