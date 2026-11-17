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

test('보통 글과 이모지·기호는 받는다', () => {
  for (const value of [
    '오늘도 할 일 다 끝내셨네요! 불 켜진 창문 보고 놀러 왔어요. 내일도 같이 힘내요 :)',
    'Starlit Days 최고!',
    '👍🏻✨🐱',
    '「방」 예뻐요 ~♡',
  ])
    assert.equal(normalizeGuestbookText(value), value);
});
