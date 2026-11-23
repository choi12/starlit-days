// 이웃 방의 방명록 화면. 이웃 방 화면의 「방명록」 버튼으로 열고, 글을 읽고 남기며 내 글을 지운다
import { useLocalSearchParams } from 'expo-router';
import { GuestbookScreen } from '../../guestbook/guestbook-screen';
import { slotRoom } from '../../neighbors/api';
import { RoomUnavailable } from '../../neighbors/room-unavailable';

export default function NeighborGuestbookScreen() {
  // owner는 안내에 쓸 방 주인 닉네임이다(이웃 방 화면이 넘긴다)
  const { slot, owner } = useLocalSearchParams<{
    slot: string;
    owner?: string;
  }>();
  const room = slotRoom(slot);
  return room ? (
    <GuestbookScreen room={room} owner={owner} />
  ) : (
    <RoomUnavailable />
  );
}
