// 내 방명록 화면. 「내 방」의 「방명록」 버튼으로 열고, 이웃이 내 방에 남긴 글을 읽고 지운다
import { GuestbookScreen } from '../../guestbook/guestbook-screen';

export default function MyGuestbookScreen() {
  return <GuestbookScreen room={null} />;
}
