// 닉네임·방명록 금칙어 검사가 막는 말과 막지 않는 보통 말을 DB 없이 확인하는 단위 테스트
import { describe, expect, it } from 'vitest';
import {
  compact,
  hasBannedWord,
  hasProfanity,
  IMPERSONATION_ALONE,
  IMPERSONATION_ANYWHERE,
  PROFANITY_ALONE,
  PROFANITY_ANYWHERE,
} from './banned-words.js';

const BANNED_ANYWHERE = [...PROFANITY_ANYWHERE, ...IMPERSONATION_ANYWHERE];
const BANNED_ALONE = [...PROFANITY_ALONE, ...IMPERSONATION_ALONE];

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

describe('hasProfanity', () => {
  it('욕설·비하어 목록의 말은 그대로 쓰면 막는다', () => {
    for (const word of [...PROFANITY_ANYWHERE, ...PROFANITY_ALONE])
      expect(hasProfanity(word), word).toBe(true);
  });

  it('어디에 들어 있어도 막는 욕설은 글 안에 있거나 대문자로 써도 막는다', () => {
    for (const value of [
      '진짜 씨발 짜증나',
      '너 병신이야?',
      'What the FUCK',
      '씨발'.normalize('NFD'),
    ])
      expect(hasProfanity(value), value).toBe(true);
  });

  it('방명록 규칙이 받는 보이지 않는 글자(ZWJ·모양 고르기)를 끼워 써도 막는다', () => {
    for (const value of ['씨\u{200d}발', '씨\u{fe0f}발', '병\u{fe0e}신아'])
      expect(hasProfanity(value), JSON.stringify(value)).toBe(true);
    // 이모지를 이은 보통 글은 그대로 받는다
    expect(hasProfanity('응원해요 👨\u{200d}👩\u{200d}👧 ❤\u{fe0f}')).toBe(
      false,
    );
  });

  it('그 말만 쓸 때 막는 욕설은 글 전체가 그 말일 때만 막는다', () => {
    for (const value of ['미친', ' 새끼 ', 'SEX'])
      expect(hasProfanity(value), value).toBe(true);
    for (const value of ['미친 듯이 웃었어요', '새끼 고양이 귀여워', '껌 씹기'])
      expect(hasProfanity(value), value).toBe(false);
  });

  it('띄어쓰기를 지우지 않아서 보통 문장은 막지 않는다', () => {
    for (const value of [
      '유리병 신기해요',
      '씨 발라 먹기',
      '새끼 고양이 귀여워',
      '오늘도 할 일 다 끝내셨네요! 내일도 같이 힘내요 :)',
    ])
      expect(hasProfanity(value), value).toBe(false);
  });

  it('사칭어는 글에서 막지 않는다', () => {
    for (const value of [
      'Starlit Days 최고!',
      '운영자님 고마워요',
      '관리자',
      '공식',
    ])
      expect(hasProfanity(value), value).toBe(false);
  });
});
