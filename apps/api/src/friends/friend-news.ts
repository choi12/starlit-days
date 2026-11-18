// 회원에게 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지 센다. 내 정보·내 방·건물 응답이 같이 쓴다
// (내 정보를 주는 회원 모듈은 회원 세션 가드를 빌려 쓰는 친구 모듈을 가져올 수 없어서 서비스가 아니라 함수다)
import type { EntityManager } from 'typeorm';
import { User } from '../users/user.entity.js';
import { FriendRequest } from './friend-request.entity.js';
import { Friendship } from './friendship.entity.js';

// 친구 화면에서 본 시각보다 늦게 온, 나에게 보이는(거절·취소하지 않은) 받은 신청이나, 상대가 받아 줘서 생긴 내 친구 줄이 있는지.
// 내가 한 일(받아 주기, 상대가 먼저 보낸 뒤 내가 보낸 신청)은 소식이 아니다
export async function hasNewFriends(
  manager: EntityManager,
  userId: number,
): Promise<boolean> {
  const user = await manager.findOne(User, {
    select: { id: true, friendsSeenAt: true },
    where: { id: userId },
  });
  if (!user) return false;
  const seen = user.friendsSeenAt;
  const received = manager
    .createQueryBuilder(FriendRequest, 'request')
    .where('request.recipientId = :userId', { userId })
    .andWhere('request.rejectedAt IS NULL')
    .andWhere('request.canceledAt IS NULL');
  const accepted = manager
    .createQueryBuilder(Friendship, 'friendship')
    .where('friendship.userId = :userId', { userId })
    .andWhere('friendship.accepted = TRUE');
  if (seen) {
    received.andWhere('request.requestedAt > :seen', { seen });
    accepted.andWhere('friendship.createdAt > :seen', { seen });
  }
  return (await received.getExists()) || accepted.getExists();
}
