// 관리자 회원 화면의 목록과 회원 수. 목록을 보면 접속기록에 남긴다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import {
  AccessLogsService,
  type Actor,
} from '../access-logs/access-logs.service.js';
import { User } from '../users/user.entity.js';
import {
  type IdentityProvider,
  UserIdentity,
} from '../users/user-identity.entity.js';
import { UserRuleAgreement } from '../users/user-rule-agreement.entity.js';

export const USER_PAGE_SIZE = 50;

// 목록 한 줄. 구글 계정 번호(sub)는 관리자가 쓸 데가 없어 넣지 않는다.
// nickname은 아직 짓지 않았으면, rulesVersion(가장 최근에 동의한 이용 규칙 판)은 아직 동의하지 않았으면 null이다
export type UserListRow = {
  id: number;
  nickname: string | null;
  createdAt: string;
  lastLoginAt: string;
  providers: IdentityProvider[];
  rulesVersion: string | null;
};

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserIdentity)
    private readonly identities: Repository<UserIdentity>,
    @InjectRepository(UserRuleAgreement)
    private readonly agreements: Repository<UserRuleAgreement>,
    private readonly accessLogs: AccessLogsService,
  ) {}

  // 최근 가입부터 한 쪽씩. total이 전체 회원 수다. 화면에 보낸 회원 번호를 남긴다
  async list(
    page: number,
    actor: Actor,
  ): Promise<{ rows: UserListRow[]; total: number }> {
    const [users, total] = await this.users.findAndCount({
      order: { id: 'DESC' },
      skip: (page - 1) * USER_PAGE_SIZE,
      take: USER_PAGE_SIZE,
    });
    const ids = users.map(({ id }) => id);
    const [identities, agreements] = ids.length
      ? await Promise.all([
          this.identities
            .createQueryBuilder('identity')
            .select(['identity.userId', 'identity.provider'])
            .where('identity.userId IN (:...ids)', { ids })
            .getMany(),
          // 늦게 동의한 판이 뒤에 온다
          this.agreements.find({
            where: { userId: In(ids) },
            order: { agreedAt: 'ASC', version: 'ASC' },
          }),
        ])
      : [[], []];
    await this.accessLogs.record({
      ...actor,
      action: 'users.list',
      detail: `${page}쪽`,
      userIds: ids,
    });
    return {
      rows: users.map((user) => ({
        id: user.id,
        nickname: user.nickname,
        createdAt: user.createdAt.toISOString(),
        lastLoginAt: user.lastLoginAt.toISOString(),
        providers: identities
          .filter((identity) => identity.userId === user.id)
          .map((identity) => identity.provider),
        rulesVersion:
          agreements.findLast((agreement) => agreement.userId === user.id)
            ?.version ?? null,
      })),
      total,
    };
  }
}
