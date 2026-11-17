// 앱 「이웃」 탭의 높은 건물 그림: 내 창문 하나와 이웃 창문들

// 창문은 4열 × 5층이고 그중 하나가 내 창문이다. api는 이 수만큼 이웃 칸을 채운다
const COLUMNS = 4;
const FLOORS = 5;
export const BUILDING_NEIGHBORS = COLUMNS * FLOORS - 1;
