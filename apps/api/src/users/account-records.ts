// 정지 중인지 찾기, 다시 가입 막기, 회원을 지울 때 남기는 기록(신고·정지 기록 1년, 다시 가입 막기), 기한이 지난 기록 지우기.
// 회원의 계정 삭제와 관리자의 계정 삭제가 같이 쓴다
import { createHash } from 'node:crypto';
import type { IdentityProvider } from '@starlit-days/shared';
import { type EntityManager, IsNull, LessThanOrEqual, MoreThan } from 'typeorm';
import { Report } from '../reports/report.entity.js';
import { SignupBlock, type SignupBlockCause } from './signup-block.entity.js';
import { User } from './user.entity.js';
import { UserIdentity } from './user-identity.entity.js';
import { UserSuspension } from './user-suspension.entity.js';

// 탈퇴·삭제 뒤 신고·정지 기록을 두는 기간이자 관리자가 지운 계정의 다시 가입을 막는 기간(1년, UTC 달력)
export function oneYearAfter(from: Date): Date {
  const end = new Date(from);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  return end;
}

// 로그인 수단 이름을 붙여 해시해서 다른 수단의 같은 계정 번호와 겹치지 않는다
export function subjectHash(
  provider: IdentityProvider,
  subject: string,
): string {
  return createHash('sha256').update(`${provider}:${subject}`).digest('hex');
}

// 풀지 않았고 끝나는 때가 지금보다 뒤인 정지. 한 회원에 하나뿐이다
export function activeSuspension(
  manager: EntityManager,
  userId: number,
  now: Date,
): Promise<UserSuspension | null> {
  return manager.findOne(UserSuspension, {
    where: { userId, liftedAt: IsNull(), endsAt: MoreThan(now) },
    order: { endsAt: 'DESC' },
  });
}

// 이 계정의 다시 가입을 막는 끝. 막지 않으면 null이다
export async function signupBlockedUntil(
  manager: EntityManager,
  provider: IdentityProvider,
  subject: string,
  now: Date,
): Promise<Date | null> {
  const block = await manager.findOne(SignupBlock, {
    where: {
      subjectHash: subjectHash(provider, subject),
      blockedUntil: MoreThan(now),
    },
    order: { blockedUntil: 'DESC' },
  });
  return block?.blockedUntil ?? null;
}

// 회원을 지운다. 회원 행을 쓰기 잠금으로 읽은 트랜잭션 안에서 부른다.
// block이 있으면 그 회원의 로그인 수단마다 다시 가입 막기를 남기고, 신고당한 기록과 정지 기록은 1년 뒤 지우게 한다.
// 그 밖의 회원 데이터는 외래 키(ON DELETE CASCADE)로 같은 문장 안에서 지워진다
export async function removeMember(
  manager: EntityManager,
  userId: number,
  now: Date,
  block: { until: Date; cause: SignupBlockCause } | null,
): Promise<void> {
  if (block) {
    const identities = await manager.findBy(UserIdentity, { userId });
    if (identities.length > 0)
      await manager.insert(
        SignupBlock,
        identities.map(({ provider, subject }) => ({
          subjectHash: subjectHash(provider, subject),
          blockedUntil: block.until,
          cause: block.cause,
          createdAt: now,
        })),
      );
  }
  const purgeAfter = oneYearAfter(now);
  await manager.update(Report, { reportedId: userId }, { purgeAfter });
  await manager.update(UserSuspension, { userId }, { purgeAfter });
  await manager.delete(User, { id: userId });
}

// 기한이 지난 신고·정지 기록과 다시 가입 막기를 지운다. 한 시간마다 도는 정리가 부른다(다시 가입 막기는 읽을 때 기한을 본다)
export async function purgeExpiredRecords(
  manager: EntityManager,
  now: Date,
): Promise<void> {
  await manager.delete(Report, { purgeAfter: LessThanOrEqual(now) });
  await manager.delete(UserSuspension, { purgeAfter: LessThanOrEqual(now) });
  await manager.delete(SignupBlock, { blockedUntil: LessThanOrEqual(now) });
}
