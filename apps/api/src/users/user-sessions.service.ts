// 앱 회원 세션을 만들고, 30일 제한과 정지 중인지를 확인하고, 끝낸다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, IsNull, MoreThan, type Repository } from 'typeorm';
import { hashToken, newToken } from '../common/tokens.js';
import { UserSession } from './user-session.entity.js';
import { UserSuspension } from './user-suspension.entity.js';

// 할 일·기록은 명단보다 덜 민감해서 NIST SP 800-63B-4 AAL1(전체 제한 30일 이하, 쉬는 시간 제한은 선택)에 맞췄다.
// 끝나면 앱이 구글로 화면 없이 다시 로그인해 새 세션을 받는다
export const USER_SESSION_MS = 30 * 24 * 60 * 60_000;

export function isUserSessionExpired(
  session: Pick<UserSession, 'createdAt'>,
  now: number,
): boolean {
  return now - session.createdAt.getTime() >= USER_SESSION_MS;
}

// 살아 있는 세션의 회원과, 그 회원이 지금 정지 중인지
export type ActiveSession = { userId: number; suspended: boolean };

@Injectable()
export class UserSessionsService {
  constructor(
    @InjectRepository(UserSession)
    private readonly sessions: Repository<UserSession>,
    @InjectRepository(UserSuspension)
    private readonly suspensions: Repository<UserSuspension>,
  ) {}

  // 새 세션을 만들고 앱에 줄 토큰을 돌려준다. 가입은 manager로 회원 만들기와 같은 트랜잭션에 넣는다
  async create(
    userId: number,
    now: Date,
    manager?: EntityManager,
  ): Promise<string> {
    const token = newToken();
    const sessions = manager?.getRepository(UserSession) ?? this.sessions;
    await sessions.insert({
      tokenHash: hashToken(token),
      userId,
      createdAt: now,
    });
    return token;
  }

  // 끝난 세션을 지운다. 범위 삭제가 다른 가입과 잠금을 다투지 않게 트랜잭션 밖에서 부른다
  async deleteExpired(now: Date): Promise<void> {
    await this.sessions
      .createQueryBuilder()
      .delete()
      .where('created_at <= :expired', {
        expired: new Date(now.getTime() - USER_SESSION_MS),
      })
      .execute();
  }

  // 살아 있는 세션. 없거나 끝났으면 null이고, 끝난 세션은 지운다.
  // 정지는 세션을 끝내지 않는다(정지 화면을 보고 로그아웃·계정 삭제를 하려면 로그인해 있어야 한다)
  async findActive(token: string): Promise<ActiveSession | null> {
    const tokenHash = hashToken(token);
    const session = await this.sessions.findOneBy({ tokenHash });
    if (!session) return null;
    const now = new Date();
    if (isUserSessionExpired(session, now.getTime())) {
      await this.sessions.delete({ tokenHash });
      return null;
    }
    const suspended = await this.suspensions.existsBy({
      userId: session.userId,
      liftedAt: IsNull(),
      endsAt: MoreThan(now),
    });
    return { userId: session.userId, suspended };
  }

  async revoke(token: string): Promise<void> {
    await this.sessions.delete({ tokenHash: hashToken(token) });
  }
}
