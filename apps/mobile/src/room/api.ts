// 내 방 api(유리병에 든 별 수)를 부른다
import { request } from '../auth/api';

// stars는 지금까지 끝낸 할 일 기록 수다. 병 하나에 드는 별 수는 그림 패키지의 JAR_CAPACITY다
export type Room = {
  stars: number;
};

export function fetchRoom(token: string): Promise<Room> {
  return request('GET', '/me/room', { token });
}
