// 방명록 글을 한 줄로 맞추고 길이·글자를 검사하는 규칙을 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUESTBOOK_MAX_LENGTH,
  guestbookLength,
  normalizeGuestbookText,
} from '../src/guestbook.ts';

test('줄바꿈을 포함한 공백 묶음을 띄어쓰기 하나로 바꾸고 앞뒤 공백을 지운다', () => {
  assert.equal(
    normalizeGuestbookText('  오늘도\n\n 힘내요\t:)  '),
    '오늘도 힘내요 :)',
  );
});

test('NFC로 모은다', () => {
  assert.equal(normalizeGuestbookText('안녕'.normalize('NFD')), '안녕');
});

test('비었거나 공백뿐이면 null이다', () => {
  for (const value of ['', '   ', '\n\t'])
    assert.equal(normalizeGuestbookText(value), null, JSON.stringify(value));
});

test('50자까지 받고 51자는 null이다. 이모지 하나는 한 글자다', () => {
  assert.equal(GUESTBOOK_MAX_LENGTH, 50);
  const fifty = '가'.repeat(49) + '🌟';
  assert.equal(guestbookLength(fifty), 50);
  assert.equal(normalizeGuestbookText(fifty), fifty);
  assert.equal(normalizeGuestbookText(fifty + '가'), null);
  // 앞뒤 공백은 지운 뒤에 센다
  assert.equal(normalizeGuestbookText(` ${fifty} `), fifty);
});

test('제어 문자나 짝 없는 서로게이트가 있으면 null이다', () => {
  for (const value of [
    '안녕\u0000',
    '\u0007삐',
    '안\u007f녕',
    '\u0085',
    '별\ud83c',
    '\udf1f별',
  ])
    assert.equal(normalizeGuestbookText(value), null, JSON.stringify(value));
});

test('보이지 않는 글자나 방향 제어 문자가 있으면 null이다', () => {
  for (const value of [
    '\u{200b}',
    '안녕\u{200b}하세요',
    '\u{202e}요세하녕안',
    '안\u{2066}녕\u{2069}',
    '\u{3164}',
    '안녕\u{3164}',
    '\u{115f}\u{1160}',
    '\u{ffa0}',
    '소프트\u{ad}하이픈',
    '안녕\u{e0041}\u{e0042}',
    '\u{e0067}\u{e0062}\u{e007f}',
    '가\u{e0100}',
  ])
    assert.equal(normalizeGuestbookText(value), null, JSON.stringify(value));
});

test('결합 문자나 이모지를 잇는 글자만 있으면 null이다', () => {
  for (const value of [
    '\u{301}',
    '\u{301}\u{301}\u{301}',
    '\u{20e3}',
    '\u{200d}',
    '\u{fe0f}',
    '\u{200d} \u{200d}',
  ])
    assert.equal(normalizeGuestbookText(value), null, JSON.stringify(value));
});

test('ZWJ·모양 고르기·깃발 태그로 이은 이모지와 악센트가 붙은 글자는 받는다', () => {
  for (const value of [
    '\u{1f468}\u{200d}\u{1f469}\u{200d}\u{1f467} 가족',
    '\u{2764}\u{fe0f} 고마워요',
    '1\u{fe0f}\u{20e3}등!',
    '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f} 스코틀랜드',
    'Ñandú q\u{301} \u{1f9a4}',
  ])
    assert.equal(normalizeGuestbookText(value), value, JSON.stringify(value));
});

test('보통 글과 이모지·기호는 받는다', () => {
  for (const value of [
    '오늘도 할 일 다 끝내셨네요! 불 켜진 창문 보고 놀러 왔어요. 내일도 같이 힘내요 :)',
    'Starlit Days 최고!',
    '👍🏻✨🐱',
    '「방」 예뻐요 ~♡',
  ])
    assert.equal(normalizeGuestbookText(value), value);
});
