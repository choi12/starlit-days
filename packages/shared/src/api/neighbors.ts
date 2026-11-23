// 이웃 건물·이웃 방 api의 응답 모양. api가 돌려주고 앱이 받는다
import type { Avatar } from '@starlit-days/pixel-art';
import type { FriendRelation } from './friends.ts';
import type { Room } from './rooms.ts';

// 창문 하나. lit은 그 회원의 오늘(그 회원의 시간대·하루 시각으로 센 날) 날짜로 끝낸 할 일이 있는지다
export type BuildingWindow = { lit: boolean };

// 이웃 창문에는 창문을 누르면 이름표에 보일 그 이웃의 지금 닉네임과 모습이 있다(이웃 방에 들어가면 보이는 것과 같다).
// 닉네임이 없는 이웃은 볼 때 빠지지만 칸이 남는 동안을 위해 null일 수 있다
export type NeighborWindow = BuildingWindow & {
  nickname: string | null;
  avatar: Avatar | null;
};

// neighbors는 칸 번호 순서의 이웃 창문이고 null은 빈 방이다. 칸 수는 그림 패키지의 BUILDING_NEIGHBORS다. 이웃의 회원 번호는 주지 않는다
export type Building = {
  mine: BuildingWindow;
  neighbors: (NeighborWindow | null)[];
};

// 내 건물에는 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지(friends)도 담는다. 「친구」 탭 아이콘의 점이다
export type MyBuilding = Building & { friends: boolean };

// 이웃 방. 주인의 모습·닉네임·유리병의 별 수·놓인 물건·방 꾸미기와, 오늘(방 주인의 하루) 내가 응원했는지, 나와 주인의 친구 사이다.
// 닉네임은 닉네임이 생기기 전에 건물에 들어온 이웃이 아직 짓지 않았으면 null이다. 주인의 회원 번호와 펫 이름은 주지 않는다
export type NeighborRoom = Room & {
  avatar: Avatar;
  nickname: string | null;
  cheered: boolean;
  friend: FriendRelation;
};
