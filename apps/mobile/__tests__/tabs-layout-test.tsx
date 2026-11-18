// 하단 탭이 「오늘」·「내 방」·「이웃」 순서로 보이고, 누르면 그 화면으로 바뀌며, 본 적 없는 친구 소식이 있으면 「이웃」 탭 아이콘에 점이 뜨는지 확인하는 테스트
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import { Text } from '../src/ui/text';

// 친구 소식은 테스트가 정한다(처음에는 없음)
let mockFriendNews = false;
jest.mock('../src/friends/friend-news-context', () => ({
  useFriendNews: () => [mockFriendNews, jest.fn()],
}));

beforeEach(() => {
  mockFriendNews = false;
});

// 탭 묶음 레이아웃만 보려고 세 화면은 글자 하나로 바꿔 끼운다
async function renderTabs() {
  await renderRouter({
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': () => <Text>할 일 화면</Text>,
    '(tabs)/room': () => <Text>방 화면</Text>,
    '(tabs)/neighbors': () => <Text>이웃 화면</Text>,
  });
}

// 테스트는 iOS로 돈다. iOS 탭 버튼은 button 역할이고 이름에 위치를 한국어로 담는다
const tab = (name: string) => screen.getByRole('button', { name });

test('테스트는 iOS 탭 버튼으로 확인한다', () => {
  expect(Platform.OS).toBe('ios');
});

test('첫 화면은 「오늘」이고 탭은 「오늘」·「내 방」·「이웃」 순서다', async () => {
  await renderTabs();

  expect(screen.getByText('할 일 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
  expect(
    screen
      .getAllByRole('button', { name: /, 탭, / })
      .map((button) => button.props.accessibilityLabel),
  ).toEqual([
    '오늘, 탭, 3개 중 1번째',
    '내 방, 탭, 3개 중 2번째',
    '이웃, 탭, 3개 중 3번째',
  ]);
  expect(tab('오늘, 탭, 3개 중 1번째')).toBeSelected();
  expect(tab('내 방, 탭, 3개 중 2번째')).not.toBeSelected();
  expect(tab('이웃, 탭, 3개 중 3번째')).not.toBeSelected();
});

test('「내 방」 탭을 누르면 방 화면이 /room으로 열린다', async () => {
  await renderTabs();

  await fireEvent.press(tab('내 방, 탭, 3개 중 2번째'));
  expect(await screen.findByText('방 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/room');
  expect(tab('내 방, 탭, 3개 중 2번째')).toBeSelected();
});

test('「이웃」 탭을 누르면 건물 화면이 /neighbors로 열린다', async () => {
  await renderTabs();

  await fireEvent.press(tab('이웃, 탭, 3개 중 3번째'));
  expect(await screen.findByText('이웃 화면')).toBeOnTheScreen();
  expect(screen).toHavePathname('/neighbors');
  expect(tab('이웃, 탭, 3개 중 3번째')).toBeSelected();
});

test('본 적 없는 친구 소식이 있으면 「이웃」 탭 아이콘에 빨간 점을 겹치고 이름에 붙여 읽힌다', async () => {
  await renderTabs();
  expect(screen.queryByTestId('neighbors-tab-dot')).toBeNull();
  await screen.unmount();

  mockFriendNews = true;
  await renderTabs();
  // 탭 바는 고른 색과 고르지 않은 색의 아이콘을 겹쳐 그린다
  expect(screen.getAllByTestId('neighbors-tab-dot').length).toBeGreaterThan(0);
  expect(tab('이웃, 새 친구 소식 있음, 탭, 3개 중 3번째')).toBeOnTheScreen();
});
