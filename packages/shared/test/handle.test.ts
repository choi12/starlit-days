// 핸들을 맞추고 규칙을 검사하는 함수를 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
  normalizeHandle,
} from '../src/handle.ts';

test('영문·숫자·밑줄을 소문자로 맞춘다', () => {
  assert.equal(normalizeHandle('Moon_Light7'), 'moon_light7');
  assert.equal(normalizeHandle('____'), '____');
});

test('앞뒤 공백과 맨 앞의 @ 하나를 뗀다', () => {
  assert.equal(normalizeHandle('  @MoonLight '), 'moonlight');
  for (const value of ['@@moonlight', '@ moonlight', 'moon@light'])
    assert.equal(normalizeHandle(value), null, value);
});

test('4~15자만 받는다. @는 길이에 넣지 않는다', () => {
  assert.equal(HANDLE_MIN_LENGTH, 4);
  assert.equal(HANDLE_MAX_LENGTH, 15);
  assert.equal(normalizeHandle('abc'), null);
  assert.equal(normalizeHandle('abcd'), 'abcd');
  assert.equal(normalizeHandle('@abcd'), 'abcd');
  assert.equal(normalizeHandle('a'.repeat(15)), 'a'.repeat(15));
  assert.equal(normalizeHandle('a'.repeat(16)), null);
  assert.equal(normalizeHandle(''), null);
});

test('영문·숫자·밑줄 말고는 받지 않는다', () => {
  for (const value of [
    'moon.light',
    'moon-light',
    'moon light',
    '별빛별빛',
    'moonlight🌟',
    'ｍｏｏｎ',
    // 켈빈 기호는 소문자로 바꾸면 k가 된다
    'Kitty',
  ])
    assert.equal(normalizeHandle(value), null, value);
});
