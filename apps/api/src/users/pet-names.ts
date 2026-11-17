// 회원이 지은 펫 이름의 종류와 본문을 검사한다. 이름 규칙은 닉네임과 같다(names.ts)
import { PET_KINDS, type PetKind } from '@starlit-days/pixel-art';
import { z } from 'zod';
import { nameText } from './names.js';

// Object.hasOwn이라 toString 같은 상속 이름은 펫이 아니다
export const isPetKind = (value: string): value is PetKind =>
  Object.hasOwn(PET_KINDS, value);

// name이 null이면 「그대로 둘래」라 기본 이름을 쓴다
export const petNameBody = z.object({ name: nameText.nullable() });
