// e2e 테스트가 회원 행·모습·세션을 표에 바로 넣는 도움 함수. users 표에 기본값 없는 칸이 생기면 여기만 고친다
import type { Avatar } from '@starlit-days/pixel-art';
import type { DataSource } from 'typeorm';
import { hashToken, newToken } from '../../src/common/tokens.js';
import { UserAvatar } from '../../src/users/user-avatar.entity.js';
import { UserSession } from '../../src/users/user-session.entity.js';
import { newHandle, newRoomKey, User } from '../../src/users/user.entity.js';

// 가입을 마친 회원 행(나이 확인, 방 열쇠, 핸들). fields가 기본 칸을 덮는다
export function userRow(fields: Partial<User> = {}): Partial<User> {
  const now = new Date();
  return {
    createdAt: now,
    ageConfirmedAt: now,
    roomKey: newRoomKey(),
    handle: newHandle(),
    lastLoginAt: now,
    ...fields,
  };
}

// 회원 행을 넣고 회원 번호를 돌려준다
export async function insertUser(
  db: DataSource,
  fields: Partial<User> = {},
): Promise<number> {
  const { identifiers } = await db.getRepository(User).insert(userRow(fields));
  return identifiers[0].id as number;
}

// 그 회원의 모습을 넣는다(at은 만든·고친 때)
export async function insertAvatar(
  db: DataSource,
  userId: number,
  avatar: Avatar,
  at = new Date(),
): Promise<void> {
  await db
    .getRepository(UserAvatar)
    .insert({ userId, ...avatar, createdAt: at, updatedAt: at });
}

// 그 회원의 세션을 넣고 세션 토큰을 돌려준다
export async function insertSession(
  db: DataSource,
  userId: number,
  createdAt = new Date(),
): Promise<string> {
  const token = newToken();
  await db
    .getRepository(UserSession)
    .insert({ tokenHash: hashToken(token), userId, createdAt });
  return token;
}
