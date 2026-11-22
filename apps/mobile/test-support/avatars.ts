// 테스트가 쓰는 회원 모습. 처음 기본값(DEFAULT_AVATARS)이 바뀌어도 그림·펫 이름에 기대는 테스트가 그대로 돌게 따로 둔다
import type { Avatar } from '@starlit-days/pixel-art';

// 여자, 긴 머리, 노랑 니트, 강아지(콩이)
export const LOOK_F: Avatar = {
  sex: 'f',
  skin: 'tone3',
  hair: 'long',
  hairColor: 'brown',
  top: 'knit',
  topColor: 'yellow',
  bottom: 'skirt',
  bottomColor: 'purple',
  shoes: 'sneakers',
  shoesColor: 'mauve',
  pet: 'dog',
};
