// 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지를 하단 「이웃」 탭 아이콘과 「친구」 버튼이 같이 쓰는 Context.
// 내 정보·내 방·건물 응답이 채우고 친구 화면이 지운다
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  use,
  useState,
} from 'react';
import { useAuth } from '../auth/auth-context';

type FriendNewsState = [boolean, Dispatch<SetStateAction<boolean>>];

const FriendNewsContext = createContext<FriendNewsState | null>(null);

export function FriendNewsProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const fromMe = me?.friends ?? false;
  const [unseen, setUnseen] = useState(fromMe);
  // 내 정보의 값이 바뀔 때만 따른다(앱을 켤 때, 다시 받을 때, 로그아웃하면 false). 모습 저장처럼 내 정보를 앱에서 고칠 때는
  // 처음 받은 값이 그대로 남아 있어, 친구 화면이 지운 점을 되살리지 않게 값으로 비교한다
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [wasFromMe, setWasFromMe] = useState(fromMe);
  if (wasFromMe !== fromMe) {
    setWasFromMe(fromMe);
    setUnseen(fromMe);
  }

  return (
    <FriendNewsContext value={[unseen, setUnseen]}>
      {children}
    </FriendNewsContext>
  );
}

export function useFriendNews(): FriendNewsState {
  const state = use(FriendNewsContext);
  if (!state) throw new Error('FriendNewsProvider 밖에서 useFriendNews를 썼다');
  return state;
}
