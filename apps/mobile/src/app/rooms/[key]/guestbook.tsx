// 방 열쇠로 연 이웃 방의 방명록 화면. 그 방 화면의 「방명록」 버튼으로 열고, 글을 읽고 남기며 내 글을 지운다
import { useLocalSearchParams } from 'expo-router';
import { GuestbookScreen } from '../../../guestbook/guestbook-screen';

export default function KeyGuestbookScreen() {
  // owner는 안내에 쓸 방 주인 닉네임이다(이웃 방 화면이 넘긴다)
  const { key, owner } = useLocalSearchParams<{
    key: string;
    owner?: string;
  }>();
  return <GuestbookScreen room={{ roomKey: key }} owner={owner} />;
}
