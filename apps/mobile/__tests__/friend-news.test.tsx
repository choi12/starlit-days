// 친구 소식 Context가 앱을 켤 때 받은 내 정보의 값으로 시작하고, 친구 화면이 지운 점을 앱에서 고친 내 정보로 되살리지 않으며,
// 다시 받은 내 정보의 값이 바뀌면 따르고, 로그아웃하면 꺼지는지 확인하는 테스트
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable } from 'react-native';

import {
  FriendNewsProvider,
  useFriendNews,
} from '../src/friends/friend-news-context';
import { Text } from '../src/ui/text';

// 내 정보는 테스트가 바꾼다
let mockMe: { friends: boolean; nickname: string } | null = null;
jest.mock('../src/auth/auth-context', () => ({
  useAuth: () => ({ me: mockMe }),
}));

// 점이 켜졌는지 글자로 드러내고, 친구 화면처럼 점을 지우는 버튼을 둔다
function Probe() {
  const [unseen, setUnseen] = useFriendNews();
  return (
    <>
      {unseen && <Text>친구 소식 있음</Text>}
      <Pressable accessibilityRole="button" onPress={() => setUnseen(false)}>
        <Text>친구 화면 보기</Text>
      </Pressable>
    </>
  );
}

const tree = () => (
  <FriendNewsProvider>
    <Probe />
  </FriendNewsProvider>
);
const shown = () => screen.queryByText('친구 소식 있음') !== null;

test('내 정보의 값으로 시작하고, 친구 화면이 지운 점은 앱에서 고친 내 정보(같은 값)로 되살아나지 않는다', async () => {
  mockMe = { friends: true, nickname: '별빛' };
  await render(tree());
  expect(shown()).toBe(true);

  await fireEvent.press(screen.getByRole('button', { name: '친구 화면 보기' }));
  expect(shown()).toBe(false);

  // 닉네임 저장처럼 앱이 내 정보를 고치면 처음 받은 friends가 그대로 남는다
  mockMe = { ...mockMe, nickname: '달빛' };
  await screen.rerender(tree());
  expect(shown()).toBe(false);
});

test('다시 받은 내 정보의 값이 바뀌면 따르고, 로그아웃하면 꺼진다', async () => {
  mockMe = { friends: false, nickname: '별빛' };
  await render(tree());
  expect(shown()).toBe(false);

  mockMe = { friends: true, nickname: '별빛' };
  await screen.rerender(tree());
  expect(shown()).toBe(true);

  mockMe = null;
  await screen.rerender(tree());
  expect(shown()).toBe(false);
});

test('Provider 밖에서 쓰면 알린다', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(render(<Probe />)).rejects.toThrow(
    'FriendNewsProvider 밖에서 useFriendNews를 썼다',
  );
});
