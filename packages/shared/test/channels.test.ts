// 유입 경로 값으로 채널을 정하는 규칙을 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHANNELS, channelLink, channelOf } from '../src/channels.ts';
import { parseUtm } from '../src/utm.ts';

test('다섯 채널 값은 그 채널로 정한다', () => {
  for (const channel of CHANNELS) {
    assert.equal(channelOf(channel), channel);
  }
});

test('대소문자와 앞뒤 공백은 가리지 않는다', () => {
  assert.equal(channelOf('Instagram'), 'instagram');
  assert.equal(channelOf(' TikTok '), 'tiktok');
  assert.equal(channelOf('X'), 'x');
});

test('값이 없거나 비었으면 직접으로 정한다', () => {
  assert.equal(channelOf(null), 'direct');
  assert.equal(channelOf(''), 'direct');
  assert.equal(channelOf('   '), 'direct');
});

test('목록에 없는 값은 기타로 정한다', () => {
  for (const source of ['ig', 'twitter', 'instagram.com', 'deploy-check']) {
    assert.equal(channelOf(source), 'other', source);
  }
});

test('배포 링크는 채널 값과 social을 넣고, 캠페인 이름은 앞뒤 공백을 떼고 비면 뺀다', () => {
  assert.equal(
    channelLink('https://starlitdays.com', 'tiktok', ' launch '),
    'https://starlitdays.com/?utm_source=tiktok&utm_medium=social&utm_campaign=launch',
  );
  assert.equal(
    channelLink('http://localhost:8788', 'x', '  '),
    'http://localhost:8788/?utm_source=x&utm_medium=social',
  );
});

test('사이트가 배포 링크를 읽으면 같은 채널과 캠페인 이름이 나온다', () => {
  for (const channel of CHANNELS) {
    const link = channelLink(
      'https://starlitdays.com',
      channel,
      '11월 영상 & 1',
    );
    const params = Object.fromEntries(new URL(link).searchParams);
    const utm = parseUtm(params);
    assert.equal(channelOf(utm.utm_source), channel);
    assert.equal(utm.utm_campaign, '11월 영상 & 1');
  }
});
