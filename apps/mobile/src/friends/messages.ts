// 친구 신청·받아 주기가 한도에 걸렸을 때 화면에 보일 문구를 고른다. 한도가 아니면 null이라 부르는 화면이 다른 문구를 고른다
import { ApiError } from '../auth/api';

export function friendLimitMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  switch (error.code) {
    case 'friend-limit':
      return '친구는 100명까지예요. 친구를 끊으면 새 친구를 맺을 수 있어요.';
    case 'their-friend-limit':
      return '이 이웃은 친구가 가득 차서 지금은 친구가 될 수 없어요.';
    case 'daily-limit':
      return '24시간 동안 보낼 수 있는 친구 신청을 모두 보냈어요. 나중에 다시 해 주세요.';
    default:
      return null;
  }
}
