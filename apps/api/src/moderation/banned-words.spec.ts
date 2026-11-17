// 닉네임 금칙어 검사가 막는 말과 막지 않는 보통 말을 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import {
  BANNED_ALONE,
  BANNED_ANYWHERE,
  compact,
  hasBannedWord,
} from './banned-words.js';

describe('금칙어 목록', () => {
  it('비교하는 꼴(소문자, 띄어쓰기 없음)로 적혀 있고 겹치지 않는다', () => {
    const all = [...BANNED_ANYWHERE, ...BANNED_ALONE];
    for (const word of all) expect(compact(word), word).toBe(word);
    expect(new Set(all).size).toBe(all.length);
  });

  it('그 말만 쓸 때 막는 말은 어디에 들어 있어도 막는 말을 품지 않는다', () => {
    for (const word of BANNED_ALONE)
      for (const part of BANNED_ANYWHERE)
        expect(word.includes(part), `${word} ⊃ ${part}`).toBe(false);
  });
});

describe('hasBannedWord', () => {
  it('목록의 말은 그대로 쓰면 막는다', () => {
    for (const word of [...BANNED_ANYWHERE, ...BANNED_ALONE])
      expect(hasBannedWord(word), word).toBe(true);
  });

  it('어디에 들어 있어도 막는 말은 앞뒤에 글자를 붙이거나 띄우거나 대문자로 써도 막는다', () => {
    for (const value of [
      '씨발놈아',
      '씨 발',
      '나는 병신',
      'FUCK',
      'Fuck you',
      '운 영 자',
      '진짜운영자',
      'StarLit',
      'starlitdays',
      '스탈릿 공식',
      'ㅅ ㅂ',
      '씨발'.normalize('NFD'), // 맥에서 붙여 넣은 풀어 쓴 한글
    ])
      expect(hasBannedWord(value), value).toBe(true);
  });

  it('그 말만 쓸 때 막는 말은 띄우거나 대문자로 써도 막는다', () => {
    for (const value of ['시 발', ' 미친 ', '관 리 자', 'ADMIN', 'Sex'])
      expect(hasBannedWord(value), value).toBe(true);
  });

  it('금칙어를 품은 보통 말과 보통 닉네임은 막지 않는다', () => {
    for (const value of [
      '시발점',
      '시발역',
      '자지 마',
      '보지 마',
      '미친 듯이',
      '아가씨 바라기',
      '새끼 고양이',
      '껌 씹기',
      '시간관리자',
      '관리',
      '운영',
      '공식 좋아',
      'badminton',
      'Sussex',
      'peacock',
      'Dickens',
      '별빛',
      '나비',
      'ㅋㅋ',
    ])
      expect(hasBannedWord(value), value).toBe(false);
  });
});
