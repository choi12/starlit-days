// 회원이 지은 펫 이름의 종류와 본문을 검사한다. 이름 규칙은 앱과 같이 쓰는 그림 패키지의 normalizePetName이다
import {
  PET_KINDS,
  normalizePetName,
  type PetKind,
} from '@starlit-days/pixel-art';
import { z } from 'zod';

// Object.hasOwn이라 toString 같은 상속 이름은 펫이 아니다
export const isPetKind = (value: string): value is PetKind =>
  Object.hasOwn(PET_KINDS, value);

// name이 null이면 「그대로 둘래」라 기본 이름을 쓴다
export const petNameBody = z.object({
  name: z
    .string()
    .transform((value, ctx) => {
      const name = normalizePetName(value);
      if (name === null) {
        ctx.addIssue({ code: 'custom', message: '이름 규칙에 맞지 않음' });
        return z.NEVER;
      }
      return name;
    })
    .nullable(),
});
