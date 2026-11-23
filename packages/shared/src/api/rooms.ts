// 내 방·모은 물건 api의 응답 모양. api가 돌려주고 앱이 받는다
import type {
  PlacedItem,
  RoomItemKind,
  RoomStyle,
  RoomStylePart,
} from '@starlit-days/pixel-art';

// 방 하나(내 방과 이웃 방이 같이 쓴다). stars는 지금까지 받은 별 수(끝낸 날마다 그날 체크를 10개까지 센 합)이고,
// 병 하나에 드는 별 수는 그림에 묶여 있어 앱이 그림 패키지의 JAR_CAPACITY로 나눈다.
// items는 방의 칸에 놓인 물건과 그 물건이 자란 날 수(그날 체크 수)이고 단계는 앱이 정한다.
// style은 방 주인이 꾸민 방(벽·벽지 무늬·바닥·러그·커튼)이고, 꾸미지 않았으면 기본 꾸미기다
export type Room = {
  stars: number;
  items: PlacedItem[];
  style: RoomStyle;
};

// 회원이 모은 별로 산 방 꾸미기 아이템 하나
export type RoomUnlock = { part: RoomStylePart; name: string };

// 내 방에는 보유 별(balance, 받은 별 − 아이템을 사는 데 쓴 별. 별을 쓴 뒤 그 별을 준 체크를 취소하면 마이너스다)과 산 아이템(unlocks),
// 본 적 없는 소식(방문·응원)이 있는지(news)와 본 적 없는 방명록 글이 있는지(guestbook), 본 적 없는 친구 소식이 있는지(friends,
// 「친구」 탭 아이콘의 점)도 담는다. 이웃 방 응답에는 넣지 않는다. 유리병(stars)은 받은 별 그대로라 사도 줄지 않는다
export type MyRoom = Room & {
  balance: number;
  unlocks: RoomUnlock[];
  news: boolean;
  guestbook: boolean;
  friends: boolean;
};

// 회원이 모은 키울 물건 하나(물건을 고른 반복 할 일 하나). id는 그 할 일의 번호이고 days는 자란 날 수(그날 체크 수)다.
// slot이 null이면 방에 놓이지 않았고, deleted면 그 할 일을 지웠다(자란 날이 있던 물건은 남고 더 자라지 않으며, 버릴 수 있다)
export type CollectedItem = {
  id: number;
  title: string;
  kind: RoomItemKind;
  slot: number | null;
  days: number;
  deleted: boolean;
};

// 모은 물건 목록. 지운 할 일의 물건도 담는다
export type CollectedItemList = { items: CollectedItem[] };
