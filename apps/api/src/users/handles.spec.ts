// 가입할 때 서버가 만드는 핸들(newHandle)이 핸들 규칙에 맞고 금칙어가 생길 수 없는지 DB 없이 확인하는 단위 테스트
import { normalizeHandle } from '@starlit-days/shared';
import { describe, expect, it } from 'vitest';
import {
  hasBannedWord,
  IMPERSONATION_ALONE,
  IMPERSONATION_ANYWHERE,
  PROFANITY_ALONE,
  PROFANITY_ANYWHERE,
} from '../moderation/banned-words.js';
import { newHandle } from './user.entity.js';

describe('newHandle', () => {
  it('user_ 뒤에 16진수 10글자이고 핸들 규칙에 맞는 꼴 그대로다', () => {
    const handles = Array.from({ length: 1000 }, newHandle);
    for (const handle of handles) {
      expect(handle).toMatch(/^user_[0-9a-f]{10}$/);
      expect(normalizeHandle(handle)).toBe(handle);
      expect(hasBannedWord(handle.replaceAll('_', ' '))).toBe(false);
    }
    expect(new Set(handles).size).toBe(handles.length);
  });

  // 금칙어 검사는 밑줄을 지우고 보므로 "user" + 16진수 안에서 어느 말도 만들어지지 않아야 한다
  it('어느 금칙어도 "user"의 뒤쪽과 16진수 글자로 만들어지지 않는다', () => {
    const words = [
      ...PROFANITY_ANYWHERE,
      ...IMPERSONATION_ANYWHERE,
      ...PROFANITY_ALONE,
      ...IMPERSONATION_ALONE,
    ];
    for (const word of words) {
      const possible =
        'user'.includes(word) ||
        [0, 1, 2, 3, 4].some(
          (n) =>
            word.startsWith('user'.slice(4 - n)) &&
            /^[0-9a-f]+$/.test(word.slice(n)),
        );
      expect(possible, word).toBe(false);
    }
  });
});
