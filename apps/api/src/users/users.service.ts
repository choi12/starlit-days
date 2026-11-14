// 구글 계정으로 회원을 찾거나 만들어 세션을 주고, 내 정보와 계정 삭제를 맡는다
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { isDuplicateEntry } from '../common/mysql-errors.js';
import { User } from './user.entity.js';
import { UserIdentity } from './user-identity.entity.js';
import { UserSessionsService } from './user-sessions.service.js';

export type Me = { id: number; createdAt: string };

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserIdentity)
    private readonly identities: Repository<UserIdentity>,
    private readonly sessions: UserSessionsService,
    private readonly dataSource: DataSource,
  ) {}

  // 이 구글 계정의 회원이면 새 세션 토큰, 아니면 아무것도 저장하지 않고 null
  async loginWithGoogle(subject: string): Promise<string | null> {
    const identity = await this.identities.findOneBy({
      provider: 'google',
      subject,
    });
    if (!identity) return null;
    const now = new Date();
    await this.users.update({ id: identity.userId }, { lastLoginAt: now });
    const token = await this.sessions.create(identity.userId, now);
    await this.sessions.deleteExpired(now);
    return token;
  }

  // 만 14세 이상을 확인한 사람의 회원·로그인 수단·세션을 한 트랜잭션에서 만든다.
  // 이미 회원이면(두 번 누르기, 동시 요청) 로그인으로 처리한다
  async signupWithGoogle(subject: string): Promise<string> {
    const existing = await this.loginWithGoogle(subject);
    if (existing) return existing;
    const now = new Date();
    try {
      const { userId, token } = await this.dataSource.transaction(
        async (manager) => {
          const { identifiers } = await manager.insert(User, {
            createdAt: now,
            ageConfirmedAt: now,
            lastLoginAt: now,
          });
          const userId = identifiers[0].id as number;
          await manager.insert(UserIdentity, {
            provider: 'google',
            subject,
            userId,
            createdAt: now,
          });
          return {
            userId,
            token: await this.sessions.create(userId, now, manager),
          };
        },
      );
      this.logger.log(`회원 가입(회원 ${userId})`);
      return token;
    } catch (error) {
      if (!isDuplicateEntry(error)) throw error;
      const token = await this.loginWithGoogle(subject);
      if (!token) throw error;
      return token;
    }
  }

  // 지운 직후의 요청처럼 회원이 없으면 null
  async findMe(userId: number): Promise<Me | null> {
    const user = await this.users.findOneBy({ id: userId });
    return user && { id: user.id, createdAt: user.createdAt.toISOString() };
  }

  // 회원을 지우면 외래 키(ON DELETE CASCADE)로 로그인 수단·세션이 같은 문장 안에서 지워진다.
  // 뒤에 회원에 딸린 표를 더할 때도 같은 방식으로 묶는다
  async remove(userId: number): Promise<void> {
    const { affected } = await this.users.delete({ id: userId });
    if (affected) this.logger.log(`회원 삭제(회원 ${userId})`);
  }
}
