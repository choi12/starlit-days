// 화면 틀 도트 아이콘(뒤로가기·탭 아이콘·버튼 아이콘·체크·더하기)이 고른 한 색으로만 칠해지고, 가운데 할 일 단추가 지름만큼의 동그라미에 아래 그림자를 두는지 확인하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  backIcon,
  buttonIcon,
  checkIcon,
  coloredIcon,
  plusIcon,
  roundButton,
  tabIcon,
  type ButtonIconName,
  type Grid,
} from '../src/index.ts';

const colorsOf = (g: Grid) => new Set(g.flat().filter((c) => c !== null));

test('아이콘은 고른 한 색으로만 칠하고 빈 칸이 있다', () => {
  const icons: [string, Grid][] = [
    ['back', backIcon('#123456')],
    ['check', checkIcon('#123456')],
    ['plus', plusIcon('#123456')],
    ...(['room', 'neighbors', 'friends', 'settings'] as const).map(
      (name): [string, Grid] => [name, tabIcon(name, '#123456')],
    ),
    ...(
      [
        'brush',
        'box',
        'roller',
        'done',
        'refresh',
        'person',
        'tag',
        'at',
        'moon',
        'block',
        'book',
        'mail',
        'door',
        'trash',
        'addFriend',
        'cancelFriend',
      ] satisfies ButtonIconName[]
    ).map((name): [string, Grid] => [name, buttonIcon(name, '#123456')]),
  ];
  for (const [name, g] of icons) {
    assert.deepEqual([...colorsOf(g)], ['#123456'], name);
    assert.ok(g.flat().includes(null), `${name} 빈 칸`);
    assert.ok(
      g.every((row) => row.length === g[0].length),
      `${name} 줄 폭`,
    );
  }
});

test('탭 아이콘은 12×12칸이고 설정 톱니는 위아래·좌우가 대칭이며 가운데가 비어 있다', () => {
  for (const name of ['room', 'neighbors', 'friends', 'settings'] as const) {
    const g = tabIcon(name, '#000000');
    assert.equal(g.length, 12, name);
    assert.equal(g[0].length, 12, name);
  }
  const gear = tabIcon('settings', '#000000');
  assert.equal(gear[5][5], null);
  gear.forEach((row, y) => {
    assert.deepEqual(row, [...row].reverse(), `${y}줄 좌우`);
    assert.deepEqual(row, gear[11 - y], `${y}줄 위아래`);
  });
});

test('색 아이콘은 줄 폭이 같고 모든 글자가 팔레트에 있다', () => {
  for (const name of ['todo'] as const) {
    const g = coloredIcon(name);
    assert.ok(
      g.every((row) => row.length === g[0].length),
      name,
    );
    assert.ok(
      g.flat().every((c) => c === null || /^#[0-9a-f]{6}$/.test(c)),
      name,
    );
  }
});

test('가운데 단추는 지름만큼의 동그라미이고 아래에 그림자 줄이 더 있다', () => {
  const g = roundButton(30, '#ffd27a', '#c9953f', 2);
  assert.equal(g.length, 32);
  assert.equal(g[0].length, 30);
  // 가운데는 채우고 모서리는 비운다
  assert.equal(g[15][15], '#ffd27a');
  assert.equal(g[0][0], null);
  // 맨 아래 두 줄의 가운데는 그림자다
  assert.equal(g[31][15], '#c9953f');
  assert.equal(g[30][15], '#c9953f');
});
